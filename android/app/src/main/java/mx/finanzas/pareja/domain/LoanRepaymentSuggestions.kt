package mx.finanzas.pareja.domain

import java.text.Normalizer
import mx.finanzas.pareja.data.LoanDirection

/** Transferencia recibida detectada en una notificación bancaria: quién la envió y cuánto. */
data class IncomingTransfer(val sender: String, val amount: Double)

// "Recibiste una transferencia de JUAN PEREZ por $300.00" / "JUAN PEREZ te envió $300" / "Te depositó JUAN PEREZ $300".
// shortcut: patrones genéricos sin ejemplos reales de cada banco; afinarlos cuando haya notificaciones de muestra.
private val RECEIVED_FROM = Regex(
    """(?:recibiste|te\s+lleg[oó]|te\s+depositaron|abono)[^$]*?\b(?:de|por\s+parte\s+de)\s+(.+?)(?=\s+(?:por|con|a\s+tu|el|desde)\b|\s*[.,;]|\s*\$|$)""",
    RegexOption.IGNORE_CASE,
)
private val SENT_YOU = Regex("""^(.+?)\s+te\s+(?:envi[oó]|transfiri[oó]|mand[oó]|deposit[oó]|pag[oó])\b""", RegexOption.IGNORE_CASE)
private val TRANSFER_AMOUNT = Regex("""(?:\$|MXN)\s*([\d,]+(?:\.\d{1,2})?)""", RegexOption.IGNORE_CASE)
private val FOREIGN = Regex("""\b(?:USD|EUR)\b""")

fun parseIncomingTransfer(n: RawNotification): IncomingTransfer? {
    val text = n.text?.trim()?.ifEmpty { null } ?: return null
    val whole = "${n.title.orEmpty()} $text"
    if (FOREIGN.containsMatchIn(whole)) return null
    val amount = TRANSFER_AMOUNT.find(whole)?.let { parseAmount(it.groupValues[1]) } ?: return null
    val sender = (RECEIVED_FROM.find(whole) ?: SENT_YOU.find(whole))?.groupValues?.get(1)?.trim()?.ifEmpty { null } ?: return null
    return IncomingTransfer(sender, amount)
}

private val ACCENTS = Regex("\\p{M}+")
private fun words(text: String): Set<String> =
    Normalizer.normalize(text.lowercase(), Normalizer.Form.NFD).replace(ACCENTS, "")
        .split(Regex("[^a-z0-9]+")).filter { it.length >= 3 }.toSet()

/**
 * Préstamo abierto que tú hiciste y que esta transferencia podría estar pagando: el nombre del préstamo comparte
 * una palabra con el remitente y el monto no rebasa lo que falta. Con varios, el más antiguo. Nunca abona solo.
 */
fun suggestRepayment(transfer: IncomingTransfer, views: List<LoanView>): LoanView? {
    val sender = words(transfer.sender)
    return views
        .filter { it.state == LoanState.OPEN && it.loan.direction == LoanDirection.LENT }
        .filter { it.remaining >= transfer.amount && words(it.loan.person).any { w -> w in sender } }
        .minByOrNull { it.loan.occurredOn }
}

fun repaymentSuggestionAlert(transfer: IncomingTransfer, view: LoanView, receivedAtMillis: Long): CycleAlert = CycleAlert(
    key = "repay:${view.loan.id}:$receivedAtMillis",
    kind = AlertKind.LOAN, cardId = "", daysLeft = 0,
    title = "${view.loan.person} te mandó ${formatMxn(transfer.amount)}",
    text = "¿Es el pago de lo que le prestaste? Registra el abono en Préstamos (faltan ${formatMxn(view.remaining)}).",
    amount = transfer.amount,
)
