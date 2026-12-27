package ke.bloom.google

import android.accounts.Account
import android.accounts.AccountManager
import android.app.Activity
import android.content.Context
import com.google.android.gms.auth.api.identity.AuthorizationRequest
import com.google.android.gms.auth.api.identity.AuthorizationResult
import com.google.android.gms.auth.api.identity.ClearTokenRequest
import com.google.android.gms.auth.api.identity.Identity
import com.google.android.gms.auth.api.identity.RevokeAccessRequest
import com.google.android.gms.common.api.ApiException
import com.google.android.gms.common.api.CommonStatusCodes
import com.google.android.gms.common.api.Scope
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Google's own sign-in for Android. Google recognises the app by its package name and signing
 * certificate, so there is no client ID, secret or return address here. Access tokens are handed to the
 * app in memory and never logged or saved.
 */
class BloomGoogleModule : Module() {
  /** Whoever is waiting for the screen that is open now. */
  private var waiting: Promise? = null

  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("BloomGoogle")

    AsyncFunction("chooseAccount") { promise: Promise ->
      val intent = AccountManager.newChooseAccountIntent(null, null, arrayOf(GOOGLE), null, null, null, null)
      show(promise) { appContext.throwingActivity.startActivityForResult(intent, CHOOSE) }
    }

    AsyncFunction("authorize") { account: String, scopes: List<String>, ask: Boolean, promise: Promise ->
      val request = AuthorizationRequest.builder()
        .setRequestedScopes(scopes.map { Scope(it) })
        .setAccount(Account(account, GOOGLE))
        .build()
      Identity.getAuthorizationClient(context).authorize(request)
        .addOnSuccessListener { result ->
          val consent = result.pendingIntent
          when {
            !result.hasResolution() || consent == null -> answer(promise, result)
            !ask -> promise.resolve(null)
            else -> show(promise) {
              appContext.throwingActivity.startIntentSenderForResult(consent.intentSender, CONSENT, null, 0, 0, 0)
            }
          }
        }
        .addOnFailureListener { promise.reject(failure(it)) }
    }

    AsyncFunction("clearToken") { token: String, promise: Promise ->
      Identity.getAuthorizationClient(context).clearToken(ClearTokenRequest.builder().setToken(token).build())
        .addOnSuccessListener { promise.resolve(null) }
        .addOnFailureListener { promise.reject(failure(it)) }
    }

    AsyncFunction("revoke") { account: String, scopes: List<String>, promise: Promise ->
      val request = RevokeAccessRequest.builder()
        .setAccount(Account(account, GOOGLE))
        .setScopes(scopes.map { Scope(it) })
        .build()
      Identity.getAuthorizationClient(context).revokeAccess(request)
        .addOnSuccessListener { promise.resolve(null) }
        .addOnFailureListener { promise.reject(failure(it)) }
    }

    OnActivityResult { _, (requestCode, resultCode, data) ->
      if (requestCode != CHOOSE && requestCode != CONSENT) return@OnActivityResult
      val promise = waiting ?: return@OnActivityResult
      waiting = null
      if (requestCode == CHOOSE) {
        promise.resolve(if (resultCode == Activity.RESULT_OK) data?.getStringExtra(AccountManager.KEY_ACCOUNT_NAME) else null)
        return@OnActivityResult
      }
      // Google puts the reason for a refusal in the same answer, so it is read whatever the result code.
      try {
        answer(promise, Identity.getAuthorizationClient(context).getAuthorizationResultFromIntent(data))
      } catch (e: ApiException) {
        promise.reject(failure(e))
      }
    }

    OnDestroy {
      waiting?.reject(GoogleException("CANCELED", "The app closed before Google answered", null))
      waiting = null
    }
  }

  /** One Google screen at a time. */
  private fun show(promise: Promise, start: () -> Unit) {
    if (waiting != null) return promise.reject(GoogleException("BUSY", "A Google screen is already open", null))
    waiting = promise
    try {
      start()
    } catch (e: Exception) {
      waiting = null
      promise.reject(failure(e))
    }
  }

  private fun answer(promise: Promise, result: AuthorizationResult) {
    val token = result.accessToken
    if (token == null) promise.reject(GoogleException("NO_TOKEN", "Google gave no access token", null))
    else promise.resolve(mapOf("token" to token, "scopes" to result.grantedScopes))
  }

  private fun failure(e: Exception): CodedException {
    val status = (e as? ApiException)?.statusCode
    return GoogleException(if (status == null) "FAILED" else CommonStatusCodes.getStatusCodeString(status), e.message ?: "Google sign-in failed", e)
  }

  private companion object {
    const val GOOGLE = "com.google"
    const val CHOOSE = 27101
    const val CONSENT = 27102
  }
}

private class GoogleException(code: String, message: String, cause: Throwable?) : CodedException(code, message, cause)
