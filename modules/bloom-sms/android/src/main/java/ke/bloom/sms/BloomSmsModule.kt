package ke.bloom.sms

import android.Manifest
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.provider.Telephony
import androidx.core.content.ContextCompat
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Reads messages from the MPESA sender and nothing else. Messages are handed to the app in
 * memory: this module never writes them to disk, logs them or sends them anywhere.
 */
class BloomSmsModule : Module() {
  private var receiver: BroadcastReceiver? = null

  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("BloomSms")
    Events("onMessage")

    AsyncFunction("readSince") { sinceMs: Double, limit: Int ->
      requirePermission(Manifest.permission.READ_SMS)
      val found = mutableListOf<Map<String, Any>>()
      context.contentResolver.query(
        Telephony.Sms.Inbox.CONTENT_URI,
        arrayOf(Telephony.Sms.BODY, Telephony.Sms.DATE),
        "${Telephony.Sms.ADDRESS} = ? AND ${Telephony.Sms.DATE} > ?",
        arrayOf(SENDER, sinceMs.toLong().toString()),
        "${Telephony.Sms.DATE} ASC"
      )?.use { cursor ->
        while (cursor.moveToNext() && found.size < limit) {
          val body = cursor.getString(0) ?: continue
          found.add(mapOf("body" to body, "at" to cursor.getLong(1).toDouble()))
        }
      }
      found
    }

    Function("startListening") { startListening() }
    Function("stopListening") { stopListening() }
    OnDestroy { stopListening() }
  }

  private fun startListening() {
    if (receiver != null) return
    requirePermission(Manifest.permission.RECEIVE_SMS)
    val next = object : BroadcastReceiver() {
      override fun onReceive(context: Context?, intent: Intent?) {
        if (intent?.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return
        val parts = Telephony.Sms.Intents.getMessagesFromIntent(intent) ?: return
        if (parts.isEmpty() || parts.any { it?.originatingAddress != SENDER }) return
        // Long messages arrive in pieces that have to be joined.
        val body = parts.joinToString("") { it.messageBody ?: "" }
        sendEvent("onMessage", mapOf("body" to body, "at" to parts[0].timestampMillis.toDouble()))
      }
    }
    // BROADCAST_SMS is held only by the system, so another app cannot fake a payment here.
    ContextCompat.registerReceiver(
      context,
      next,
      IntentFilter(Telephony.Sms.Intents.SMS_RECEIVED_ACTION),
      Manifest.permission.BROADCAST_SMS,
      null,
      ContextCompat.RECEIVER_EXPORTED
    )
    receiver = next
  }

  private fun stopListening() {
    val current = receiver ?: return
    receiver = null
    appContext.reactContext?.unregisterReceiver(current)
  }

  private fun requirePermission(name: String) {
    if (ContextCompat.checkSelfPermission(context, name) != PackageManager.PERMISSION_GRANTED) {
      throw SmsPermissionException(name)
    }
  }

  private companion object {
    const val SENDER = "MPESA"
  }
}

private class SmsPermissionException(name: String) : CodedException("$name has not been granted")
