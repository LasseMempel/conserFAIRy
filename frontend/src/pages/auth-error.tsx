import { useSearchParams, Link } from 'react-router-dom'
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from "@/components/ui/card"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { redirectToProvider, AUTH_CALLBACK_URL } from '@/lib/auth-client'

interface AuthError {
  message: string
  code?: string
}

function resolveError(searchParams: URLSearchParams): AuthError {
  const errorParam = searchParams.get('error')
  const errorDescription = searchParams.get('error_description')

  if (errorParam === 'orcid_email_missing') {
    return {
      code: errorParam,
      message:
        "Your ORCID account doesn't have a public email address, which conserFAIRy needs to create your account. " +
        "Go to orcid.org, sign in, open Account Settings → Emails, and set your email's visibility to " +
        '"Everyone" or "Trusted parties." Then try signing in again.',
    }
  }
  if (errorParam === 'network_error') {
    return {
      code: errorParam,
      message: 'A network error occurred while signing in. Please check your connection and try again.',
    }
  }
  if (errorParam === 'signup_failed') {
    return {
      code: errorParam,
      message: 'Something went wrong creating your account. Please try signing in again, or contact support if this persists.',
    }
  }
  if (errorParam) {
    return { message: errorDescription || errorParam, code: errorParam }
  }
  return { message: 'An unknown error occurred during authentication.' }
}

export function AuthErrorPage() {
  const [searchParams] = useSearchParams()
  const error = resolveError(searchParams)

  const handleRetry = () => {
    redirectToProvider('orcid', AUTH_CALLBACK_URL)
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle>Authentication Error</CardTitle>
      </CardHeader>
      <CardContent>
        <Alert variant="destructive">
          <AlertDescription>
            {error?.message}
          </AlertDescription>
        </Alert>
      </CardContent>
      <CardFooter className="flex justify-between">
        <Button variant="outline" onClick={handleRetry}>
          Try Again
        </Button>
        <Button asChild>
          <Link to="/">Return to Application</Link>
        </Button>
      </CardFooter>
    </Card>
  )
}

export default AuthErrorPage