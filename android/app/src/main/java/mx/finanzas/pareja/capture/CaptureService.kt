package mx.finanzas.pareja.capture

import android.app.Notification
import android.content.Context
import android.content.pm.ApplicationInfo
import android.os.Bundle
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import androidx.core.app.NotificationManagerCompat
import androidx.core.os.BundleCompat
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.datetime.Instant
import mx.finanzas.pareja.FinanzasApp
import mx.finanzas.pareja.alerts.AlertNotifier
import mx.finanzas.pareja.alerts.AlertPrefs
import mx.finanzas.pareja.alerts.AlertRunner
import mx.finanzas.pareja.data.IngestResult
import mx.finanzas.pareja.data.TxSource
import mx.finanzas.pareja.domain.ChargeSources
import mx.finanzas.pareja.domain.NewCharge
import mx.finanzas.pareja.domain.ParsedCharge
import mx.finanzas.pareja.domain.RawNotification
import mx.finanzas.pareja.domain.chargeAlertsFor
import mx.finanzas.pareja.domain.inferCardLast4
import mx.finanzas.pareja.domain.parseCharge
import mx.finanzas.pareja.domain.suggestRepayment
import mx.finanzas.pareja.domain.repaymentSuggestionAlert
import mx.finanzas.pareja.domain.parseIncomingTransfer
import mx.finanzas.pareja.domain.buildLoanViews
import mx.finanzas.pareja.domain.IncomingTransfer

/**
 * Lee las notificaciones de Billetera de Google y de apps de bancos/fintech (paquetes conocidos o
 * nombre de app bancario, ver [ChargeSources.isWatched]) y convierte los cobros en transacciones
 * pendientes de revisión. Cualquier otra app se ignora sin leerse.
 */
class CaptureService : NotificationListenerService() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    override fun onNotificationPosted(sbn: StatusBarNotification) {
        val extras = sbn.notification.extras
        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()
        if (!ChargeSources.isWatched(sbn.packageName, appLabel(extras), title)) return
        if (sbn.notification.flags and Notification.FLAG_GROUP_SUMMARY != 0) return

        val text = (extras.getCharSequence(Notification.EXTRA_BIG_TEXT)
            ?: extras.getCharSequence(Notification.EXTRA_TEXT))?.toString()
        val app = application as FinanzasApp

        val raw = RawNotification(sbn.packageName, title, text, Instant.fromEpochMilliseconds(sbn.postTime), appLabel(extras))
        val charge = parseCharge(raw)
        if (charge == null) {
            // Una transferencia recibida puede ser el pago de un préstamo: se sugiere el abono, nunca se registra solo.
            parseIncomingTransfer(raw)?.let { transfer ->
                scope.launch { runCatching { suggestLoanRepayment(app, transfer, sbn.postTime) } }
                return
            }
            // Con monto pero sin reconocer: se guarda solo en el teléfono para afinar parsers.
            if (text != null && text.contains('$')) {
                app.unparsedLog.add(UnparsedNotification(sbn.packageName, title, text, sbn.postTime))
            }
            return
        }

        scope.launch {
            app.captureStore.enqueue(charge)
            CaptureSync.flush(app)
        }
    }

    private suspend fun suggestLoanRepayment(app: FinanzasApp, transfer: IncomingTransfer, receivedAt: Long) {
        if (!AlertPrefs.isEnabled(app)) return
        val repo = app.repository
        val userId = repo.currentUserId() ?: return
        val views = buildLoanViews(repo.loans().filter { it.ownerId == userId }, repo.loanRepayments())
        val match = suggestRepayment(transfer, views) ?: return
        AlertNotifier.post(app, repaymentSuggestionAlert(transfer, match, receivedAt))
    }

    /** Nombre visible de la app emisora; viene en los extras, así no hace falta visibilidad de paquetes. */
    private fun appLabel(extras: Bundle): String? {
        val info = BundleCompat.getParcelable(extras, EXTRA_APP_INFO, ApplicationInfo::class.java)
        return info?.let { runCatching { packageManager.getApplicationLabel(it).toString() }.getOrNull() }
    }

    private companion object {
        const val EXTRA_APP_INFO = "android.appInfo"
    }
}

/** Envía al servidor las capturas pendientes (si hay sesión y hogar). Seguro de llamar varias veces. */
object CaptureSync {
    suspend fun flush(app: FinanzasApp) {
        val repo = app.repository
        val userId = runCatching { repo.currentUserId() }.getOrNull() ?: return
        val householdId = runCatching { repo.members() }.getOrNull()
            ?.firstOrNull { it.userId == userId }?.householdId ?: return

        val ingested = mutableListOf<Pair<ParsedCharge, IngestResult>>()
        val cards = runCatching { repo.cards() }.getOrDefault(emptyList())
        app.captureStore.drain { charge ->
            val result = repo.ingestCapture(
                householdId = householdId,
                merchant = charge.merchant,
                amount = charge.amount,
                capturedAt = charge.capturedAt,
                cardLast4 = charge.cardLast4 ?: inferCardLast4(charge, cards, userId),
                source = if (charge.sourcePackage == ChargeSources.GMAIL) TxSource.EMAIL else TxSource.NOTIFICATION,
                raw = charge.raw,
            )
            ingested += charge to result
        }
        // "Gastaste $X en Y": un aviso por cada cobro nuevo. Nunca debe romper el envío de los cobros.
        runCatching { alertNewCharges(app, ingested) }
        // Un cobro nuevo puede hacer que se supere un presupuesto: se revisa en el momento.
        runCatching { AlertRunner.run(app) }
    }

    private suspend fun alertNewCharges(app: FinanzasApp, ingested: List<Pair<ParsedCharge, IngestResult>>) {
        if (!AlertPrefs.isEnabled(app) || !AlertPrefs.isChargeAlertsEnabled(app)) return
        if (ingested.none { (_, result) -> !result.duplicate }) return

        // La tarjeta solo se consulta si el servidor identificó alguna.
        val cards = if (ingested.any { (_, result) -> !result.duplicate && result.resolvedCardId != null }) {
            app.repository.cards().associateBy { it.id }
        } else emptyMap()
        val results = ingested.map { (charge, result) ->
            NewCharge(result.txId, charge.merchant, charge.amount, result.resolvedCardId?.let(cards::get)) to result.duplicate
        }
        chargeAlertsFor(results).forEach { AlertNotifier.post(app, it) }
    }

    /** ¿Tiene esta app el permiso de "Acceso a notificaciones"? */
    fun isListenerEnabled(context: Context): Boolean =
        NotificationManagerCompat.getEnabledListenerPackages(context).contains(context.packageName)
}
