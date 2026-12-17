package mx.finanzas.pareja.domain

import mx.finanzas.pareja.data.PaymentMode
import mx.finanzas.pareja.data.Transaction
import mx.finanzas.pareja.data.TxStatus

// CSV que Excel abre bien: BOM UTF-8 para los acentos y CRLF entre filas.
private val FORMULA_START = Regex("^[=+\\-@\\t\\r]")

/** Los textos vienen de notificaciones: una celda que empiece como fórmula se vuelve texto. */
private fun cell(value: Any?): String {
    if (value == null) return ""
    val text = if (value is String && FORMULA_START.containsMatchIn(value)) "'$value" else value.toString()
    return if (text.any { it == '"' || it == ',' || it == '\r' || it == '\n' }) "\"${text.replace("\"", "\"\"")}\"" else text
}

fun toCsv(rows: List<List<Any?>>): String = "\uFEFF" + rows.joinToString("\r\n", postfix = "\r\n") { row -> row.joinToString(",") { cell(it) } }

private val TX_HEADER = listOf("Fecha", "Comercio", "Monto", "Tarjeta", "Categoría", "Tipo", "Mensualidad", "Estado", "De", "Notas")

/** Los gastos del mes tal como se ven en pantalla, con las mismas columnas que la exportación web. */
fun transactionsCsv(
    items: List<Transaction>,
    cardName: (String?) -> String?,
    categoryName: (String?) -> String?,
    ownerName: (String) -> String?,
): String = toCsv(
    listOf(TX_HEADER) + items.map { t ->
        val msi = t.paymentMode == PaymentMode.MSI
        listOf(
            t.occurredAt.toString(), t.merchant, t.amount, cardName(t.cardId), categoryName(t.categoryId),
            if (msi) "a meses" else "contado",
            if (msi) "${t.installmentNumber ?: 1} de ${t.installments}" else "",
            if (t.status == TxStatus.CONFIRMED) "confirmado" else "por revisar",
            ownerName(t.ownerId), t.notes,
        )
    },
)
