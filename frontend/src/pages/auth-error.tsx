import { useSearchParams, Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from "@/components/ui/card"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { SignInPrivacyNotice } from "@/components/privacy/privacy-link"
import { redirectToProvider, authCallbackUrl } from '@/lib/auth-client'

type ErrorKey = 'network' | 'signupFailed' | 'unknown'

const KNOWN_ERRORS: Record<string, ErrorKey> = {
  network_error: 'network',
  signup_failed: 'signupFailed',
}

/** A translated message for our own error codes; provider errors show their description (rendered as text, ADR-0018). */
function useErrorMessage(searchParams: URLSearchParams): string {
  const { t } = useTranslation()
  const code = searchParams.get('error')
  if (code && Object.hasOwn(KNOWN_ERRORS, code)) return t(`auth.errors.${KNOWN_ERRORS[code]}`)
  if (code) return searchParams.get('error_description') || code
  return t('auth.errors.unknown')
}

export function AuthErrorPage() {
  const [searchParams] = useSearchParams()
  const { t } = useTranslation()
  const message = useErrorMessage(searchParams)

  const handleRetry = () => {
    redirectToProvider('orcid', authCallbackUrl())
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle>{t('auth.errorTitle')}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        <Alert variant="destructive">
          <AlertDescription>
            {message}
          </AlertDescription>
        </Alert>
        <SignInPrivacyNotice />
      </CardContent>
      <CardFooter className="flex justify-between">
        <Button variant="outline" onClick={handleRetry}>
          {t('auth.tryAgain')}
        </Button>
        <Button asChild>
          <Link to="/">{t('auth.returnToApp')}</Link>
        </Button>
      </CardFooter>
    </Card>
  )
}

export default AuthErrorPage