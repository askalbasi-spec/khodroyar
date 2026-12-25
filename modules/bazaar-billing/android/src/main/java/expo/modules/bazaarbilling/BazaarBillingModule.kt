package expo.modules.bazaarbilling

import android.os.Handler
import android.os.Looper
import androidx.activity.ComponentActivity
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import ir.cafebazaar.poolakey.Connection
import ir.cafebazaar.poolakey.ConnectionState
import ir.cafebazaar.poolakey.Payment
import ir.cafebazaar.poolakey.config.PaymentConfiguration
import ir.cafebazaar.poolakey.config.SecurityCheck
import ir.cafebazaar.poolakey.request.PurchaseRequest
import ir.cafebazaar.poolakey.entity.PurchaseInfo

/**
 * پل نازک بین JS و Poolakey. منطق تصمیم‌گیری (اشتراک فعال است یا نه) در JS است؛
 * اینجا فقط اتصال به بازار، شروع خرید اشتراک و پرسش از اشتراک‌های فعال انجام می‌شود.
 */
class BazaarBillingModule : Module() {
  private var payment: Payment? = null
  private var connection: Connection? = null
  private val main = Handler(Looper.getMainLooper())

  private fun toMap(info: PurchaseInfo): Map<String, Any?> = mapOf(
    "productId" to info.productId,
    "orderId" to info.orderId,
    "purchaseToken" to info.purchaseToken,
    "payload" to info.payload,
    "purchaseTime" to info.purchaseTime,
    "purchaseState" to info.purchaseState.name,
    "dataSignature" to info.dataSignature,
  )

  override fun definition() = ModuleDefinition {
    Name("BazaarBilling")

    AsyncFunction("connect") { rsaPublicKey: String, promise: Promise ->
      val context = appContext.reactContext
        ?: return@AsyncFunction promise.reject(CodedException("E_NO_CONTEXT", "context unavailable", null))
      if (connection?.getState() == ConnectionState.Connected) {
        return@AsyncFunction promise.resolve(true)
      }
      val security = if (rsaPublicKey.isBlank()) SecurityCheck.Disable else SecurityCheck.Enable(rsaPublicKey)
      val p = Payment(context = context, config = PaymentConfiguration(localSecurityCheck = security))
      payment = p
      var settled = false
      connection = p.connect {
        connectionSucceed {
          if (!settled) { settled = true; promise.resolve(true) }
        }
        connectionFailed { t ->
          if (!settled) { settled = true; promise.reject(CodedException("E_CONNECT", t.message ?: "connection failed", t)) }
        }
        disconnected { }
      }
    }

    AsyncFunction("subscribe") { productId: String, payload: String, promise: Promise ->
      val p = payment
        ?: return@AsyncFunction promise.reject(CodedException("E_NOT_CONNECTED", "not connected", null))
      val activity = appContext.currentActivity as? ComponentActivity
        ?: return@AsyncFunction promise.reject(CodedException("E_NO_ACTIVITY", "activity unavailable", null))
      var settled = false
      main.post {
        p.subscribeProduct(
          registry = activity.activityResultRegistry,
          request = PurchaseRequest(productId = productId, payload = payload),
        ) {
          purchaseFlowBegan { }
          failedToBeginFlow { t ->
            if (!settled) { settled = true; promise.reject(CodedException("E_BEGIN", t.message ?: "failed to begin", t)) }
          }
          purchaseSucceed { info ->
            if (!settled) { settled = true; promise.resolve(toMap(info)) }
          }
          purchaseCanceled {
            if (!settled) { settled = true; promise.reject(CodedException("E_CANCELED", "canceled", null)) }
          }
          purchaseFailed { t ->
            if (!settled) { settled = true; promise.reject(CodedException("E_PURCHASE", t.message ?: "purchase failed", t)) }
          }
        }
      }
    }

    AsyncFunction("purchase") { productId: String, payload: String, promise: Promise ->
      val p = payment
        ?: return@AsyncFunction promise.reject(CodedException("E_NOT_CONNECTED", "not connected", null))
      val activity = appContext.currentActivity as? ComponentActivity
        ?: return@AsyncFunction promise.reject(CodedException("E_NO_ACTIVITY", "activity unavailable", null))
      var settled = false
      main.post {
        p.purchaseProduct(
          registry = activity.activityResultRegistry,
          request = PurchaseRequest(productId = productId, payload = payload),
        ) {
          purchaseFlowBegan { }
          failedToBeginFlow { t ->
            if (!settled) { settled = true; promise.reject(CodedException("E_BEGIN", t.message ?: "failed to begin", t)) }
          }
          purchaseSucceed { info ->
            if (!settled) { settled = true; promise.resolve(toMap(info)) }
          }
          purchaseCanceled {
            if (!settled) { settled = true; promise.reject(CodedException("E_CANCELED", "canceled", null)) }
          }
          purchaseFailed { t ->
            if (!settled) { settled = true; promise.reject(CodedException("E_PURCHASE", t.message ?: "purchase failed", t)) }
          }
        }
      }
    }

    AsyncFunction("getPurchasedProducts") { promise: Promise ->
      val p = payment
        ?: return@AsyncFunction promise.reject(CodedException("E_NOT_CONNECTED", "not connected", null))
      p.getPurchasedProducts {
        querySucceed { list -> promise.resolve(list.map { toMap(it) }) }
        queryFailed { t -> promise.reject(CodedException("E_QUERY", t.message ?: "query failed", t)) }
      }
    }

    AsyncFunction("getActiveSubscriptions") { promise: Promise ->
      val p = payment
        ?: return@AsyncFunction promise.reject(CodedException("E_NOT_CONNECTED", "not connected", null))
      p.getSubscribedProducts {
        querySucceed { list -> promise.resolve(list.map { toMap(it) }) }
        queryFailed { t -> promise.reject(CodedException("E_QUERY", t.message ?: "query failed", t)) }
      }
    }

    AsyncFunction("disconnect") {
      connection?.disconnect()
      connection = null
      payment = null
    }

    OnDestroy {
      connection?.disconnect()
    }
  }
}
