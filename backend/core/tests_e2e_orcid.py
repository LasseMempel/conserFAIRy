"""End-to-end test of the ORCID OAuth handshake with a mocked ORCID server.

This exercises the real allauth flow end-to-end — login redirect, callback,
token exchange and profile fetch — while mocking the external ORCID HTTP
endpoints via the `responses` library. This makes the handshake deterministic
and runnable in CI without touching the real sandbox.

The ORCID endpoints mocked (see allauth's OrcidOAuth2Adapter):
  - token:  POST {api_domain}/oauth/token          (MEMBER_API -> api.*)
  - record: GET  {api_domain}/v3.0/{orcid}/record
"""

from urllib.parse import urlencode

import responses

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.urls import reverse

from allauth.socialaccount.models import SocialAccount

ORCID = "0000-0002-1825-0097"
TOKEN_URL = "https://api.sandbox.orcid.org/oauth/token"
RECORD_URL = f"https://api.sandbox.orcid.org/v3.0/{ORCID}/record"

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

    def _mock_orcid(self, access_token="mock-access-token"):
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
            json=RECORD_RESPONSE,
            status=200,
        )

    @responses.activate
    def test_complete_orcid_login_creates_user(self):
        self._mock_orcid()

        # 1. Initiate the login flow via the headless redirect endpoint.
        #    This stores the flow state in the session and 302s to ORCID.
        redirect = self.client.post(
            "/_allauth/browser/v1/auth/provider/redirect",
            {
                "provider": "orcid",
                "callback_url": "http://127.0.0.1:5173/auth/callback",
                "process": "login",
            },
        )
        self.assertEqual(redirect.status_code, 302)
        location = redirect.headers["Location"]
        self.assertIn("sandbox.orcid.org/oauth/authorize", location)

        # Extract the state param from the authorize URL.
        from urllib.parse import parse_qs, urlparse

        state = parse_qs(urlparse(location).query)["state"][0]

        # 2. Simulate ORCID redirecting the browser back to our callback.
        callback = reverse("orcid_callback")
        response = self.client.get(f"{callback}?{urlencode({'code': 'mock-code', 'state': state})}")

        # 3. The flow should complete with a redirect into the app.
        self.assertEqual(response.status_code, 302)

        # 4. The user should now be created and linked to the ORCID account.
        user = get_user_model().objects.get()
        self.assertEqual(user.email, "jane.researcher@example.org")
        self.assertEqual(user.first_name, "Jane")
        self.assertEqual(user.last_name, "Researcher")

        account = SocialAccount.objects.get(user=user)
        self.assertEqual(account.provider, "orcid")
        self.assertEqual(account.uid, ORCID)

        # 5. The session should be authenticated.
        session = self.client.get("/_allauth/browser/v1/auth/session")
        self.assertEqual(session.status_code, 200)
        self.assertTrue(session.json()["meta"]["is_authenticated"])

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
