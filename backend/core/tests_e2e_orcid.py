"""End-to-end test of the ORCID OAuth handshake with a mocked ORCID server.

This exercises the real allauth flow end-to-end — login redirect, callback,
token exchange and profile fetch — while mocking the external ORCID HTTP
endpoints via the `responses` library. This makes the handshake deterministic
and runnable in CI without touching the real sandbox. The mocked URLs follow the configured
provider (`ORCID_BASE_DOMAIN`, `ORCID_MEMBER_API`), so the test passes with any `.env`.

The ORCID endpoints mocked (see allauth's OrcidOAuth2Adapter):
  - token:  POST {api_domain}/oauth/token          (MEMBER_API -> api.*, else pub.*)
  - record: GET  {api_domain}/v3.0/{orcid}/record
"""

import copy
from urllib.parse import parse_qs, urlencode, urlparse

import responses

from django.conf import settings
from django.contrib.auth import get_user_model
from django.test import TestCase
from django.urls import reverse

from allauth.socialaccount.models import SocialAccount

ORCID = "0000-0002-1825-0097"
_ORCID_SETTINGS = settings.SOCIALACCOUNT_PROVIDERS["orcid"]
API_DOMAIN = ("api." if _ORCID_SETTINGS["MEMBER_API"] else "pub.") + _ORCID_SETTINGS["BASE_DOMAIN"]
TOKEN_URL = f"https://{API_DOMAIN}/oauth/token"
RECORD_URL = f"https://{API_DOMAIN}/v3.0/{ORCID}/record"

RECORD_RESPONSE = {
    "orcid-identifier": {
        "path": ORCID,
        "uri": f"https://sandbox.orcid.org/{ORCID}",
    },
    "person": {
        "name": {
            "given-names": {"value": "Jane"},
            "family-name": {"value": "Researcher"},
        },
        "emails": {
            "email": [
                {"email": "jane.researcher@example.org", "primary": True},
            ]
        },
    },
}


class OrcidOAuthFlowTests(TestCase):
    """Uses the ORCID app configured via SOCIALACCOUNT_PROVIDERS settings.

    No DB SocialApp is created so that allauth resolves to the single
    settings-backed app (creating one would raise MultipleObjectsReturned).
    """

    def _mock_orcid(self, access_token="mock-access-token", record=RECORD_RESPONSE):
        responses.add(
            responses.POST,
            TOKEN_URL,
            json={
                "access_token": access_token,
                "token_type": "bearer",
                "expires_in": 3600,
                "orcid": ORCID,
            },
            status=200,
        )
        responses.add(
            responses.GET,
            RECORD_URL,
            json=record,
            status=200,
        )

    def _login(self):
        """Run the headless redirect and the provider callback; returns the callback response."""
        redirect = self.client.post(
            "/_allauth/browser/v1/auth/provider/redirect",
            {"provider": "orcid", "callback_url": "http://127.0.0.1:5173/auth/callback", "process": "login"},
        )
        self.assertEqual(redirect.status_code, 302)
        location = redirect.headers["Location"]
        self.assertIn("sandbox.orcid.org/oauth/authorize", location)
        state = parse_qs(urlparse(location).query)["state"][0]
        callback = reverse("orcid_callback")
        return self.client.get(f"{callback}?{urlencode({'code': 'mock-code', 'state': state})}")

    @responses.activate
    def test_complete_orcid_login_creates_user(self):
        self._mock_orcid()
        response = self._login()

        # The flow should complete with a redirect into the app.
        self.assertEqual(response.status_code, 302)

        # 4. The user should now be created and linked to the ORCID account.
        user = get_user_model().objects.get()
        self.assertEqual(user.email, "jane.researcher@example.org")  # stored when public
        self.assertEqual(user.first_name, "Jane")
        self.assertEqual(user.last_name, "Researcher")
        self.assertEqual((user.orcid, user.display_name), (ORCID, "Jane Researcher"))

        account = SocialAccount.objects.get(user=user)
        self.assertEqual(account.provider, "orcid")
        self.assertEqual(account.uid, ORCID)

        # 5. The session should be authenticated.
        session = self.client.get("/_allauth/browser/v1/auth/session")
        self.assertEqual(session.status_code, 200)
        self.assertTrue(session.json()["meta"]["is_authenticated"])

    @responses.activate
    def test_login_without_public_email_creates_user(self):
        """Q7: the ORCID iD is the identity; a private email does not block signup."""
        private = copy.deepcopy(RECORD_RESPONSE)
        del private["person"]["emails"]
        self._mock_orcid(record=private)
        self.assertEqual(self._login().status_code, 302)
        user = get_user_model().objects.get()
        self.assertEqual((user.orcid, user.email), (ORCID, ""))
        session = self.client.get("/_allauth/browser/v1/auth/session").json()
        self.assertTrue(session["meta"]["is_authenticated"])
        self.assertEqual(session["data"]["user"]["orcid"], ORCID)
        self.assertEqual(session["data"]["user"]["display"], "Jane Researcher")
        self.assertNotIn("email", session["data"]["user"])

    @responses.activate
    def test_second_login_updates_the_name_and_keeps_one_user(self):
        self._mock_orcid()
        self._login()
        self.client.logout()
        renamed = copy.deepcopy(RECORD_RESPONSE)
        renamed["person"]["name"]["family-name"]["value"] = "Married-Name"
        responses.reset()
        self._mock_orcid(record=renamed)
        self.assertEqual(self._login().status_code, 302)
        user = get_user_model().objects.get()
        self.assertEqual((user.orcid, user.display_name), (ORCID, "Jane Married-Name"))

    @responses.activate
    def test_callback_with_invalid_state_rejected(self):
        """An unknown/forged state must not complete a login."""
        self._mock_orcid()
        callback = reverse("orcid_callback")
        response = self.client.get(
            f"{callback}?{urlencode({'code': 'mock-code', 'state': 'forged-state'})}"
        )
        # allauth redirects to the error page rather than creating a user.
        self.assertEqual(response.status_code, 302)
        self.assertEqual(get_user_model().objects.count(), 0)
        self.assertEqual(SocialAccount.objects.count(), 0)
