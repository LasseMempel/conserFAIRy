import { useEffect } from "react"
import { useNavigate, useSearchParams } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { useQueryClient } from "@tanstack/react-query"
import { authQueryKeys } from "@/hooks/use-session"
import { getSession, completeProviderSignup } from "@/lib/auth-client"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import { Spinner } from "@/components/ui/spinner"

/**
 * OAuth callback page - handles successful ORCID login redirect.
 *
 * This page:
 * 1. Invalidates the session cache to trigger a fresh auth check
 * 2. Forwards a provider error (allauth redirects here with `?error=…`) to the error page
 * 3. If a provider_signup flow is pending, completes it (no email needed, Q7)
 * 4. Redirects to the main app or error page based on auth state
 */
export function AuthCallbackPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [searchParams] = useSearchParams()
  const providerError = searchParams.get("error")

  useEffect(() => {
    async function handleCallback() {
      if (providerError) {
        navigate(`/auth/error?${new URLSearchParams({ error: providerError })}`, { replace: true })
        return
      }
      try {
        queryClient.invalidateQueries({ queryKey: authQueryKeys.session() })

        let session = await getSession()

        if (!session.isAuthenticated) {
          if (!(await completeProviderSignup())) {
            navigate("/auth/error?error=signup_failed")
            return
          }
          session = await getSession()
        }

        if (session.isAuthenticated) {
          navigate("/")
        } else {
          navigate("/auth/error")
        }
      } catch (error) {
        console.error("Error handling OAuth callback:", error)
        navigate("/auth/error?error=network_error")
      }
    }

    handleCallback()
  }, [navigate, queryClient, providerError])

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle>{t("auth.completing")}</CardTitle>
      </CardHeader>
      <CardContent className="flex justify-center">
        <Spinner className="size-8" />
      </CardContent>
    </Card>
  )
}

export default AuthCallbackPage
