from django.contrib.auth import get_user_model
from django.test import TestCase

from core.api import api


class HealthEndpointTests(TestCase):
    def test_health_returns_ok(self):
        response = self.client.get("/api/health")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"status": "ok"})


class OpenApiSchemaTests(TestCase):
    def test_operation_ids_are_unique_function_names(self):
        """The generated frontend client names its functions after these ids (WP-003)."""
        schema = api.get_openapi_schema()
        ids = [op["operationId"] for path in schema["paths"].values() for op in path.values()]
        self.assertEqual(len(ids), len(set(ids)))
        self.assertIn("health", ids)


class AuthenticationFlowTests(TestCase):
    """Verify the headless allauth session endpoint behaves correctly.

    These cover the session mechanics the frontend relies on. The full
    ORCID OAuth handshake is exercised end-to-end against the sandbox and
    is therefore out of scope for unit tests.
    """

    def test_session_returns_unauthenticated_by_default(self):
        response = self.client.get("/_allauth/browser/v1/auth/session")
        # Unauthenticated headless session returns 401 with a JSON payload.
        self.assertEqual(response.status_code, 401)
        data = response.json()
        self.assertFalse(data["meta"]["is_authenticated"])

    def test_session_returns_user_when_authenticated(self):
        user = get_user_model().objects.create_user(
            username="researcher", email="researcher@example.org"
        )
        self.client.force_login(user)
        response = self.client.get("/_allauth/browser/v1/auth/session")
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertTrue(data["meta"]["is_authenticated"])
        self.assertEqual(data["data"]["user"]["email"], "researcher@example.org")

    def test_providers_endpoint_returns_list(self):
        user = get_user_model().objects.create_user(
            username="researcher", email="researcher@example.org"
        )
        self.client.force_login(user)
        response = self.client.get("/_allauth/browser/v1/account/providers")
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        # The headless API returns {"data": [ {id, name}, ... ]}.
        self.assertIsInstance(payload["data"], list)
