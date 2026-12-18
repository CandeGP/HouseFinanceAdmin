package mx.finanzas.pareja.domain

const val HISTORY_MAX = 4
const val SUGGESTIONS_MAX = 6

/** Ideas cuando aún no hay suficientes gastos propios de los que sacar comercios frecuentes. */
val DEFAULT_IDEAS = listOf("Súper", "Restaurante", "Gasolina", "Café", "Uber", "Amazon")

/** La búsqueda más reciente va primero; repetirla (sin importar mayúsculas) la sube en lugar de duplicarla. */
fun pushHistory(history: List<String>, term: String, max: Int = HISTORY_MAX): List<String> {
    val clean = term.trim()
    if (clean.isEmpty()) return history
    return (listOf(clean) + history.filter { !it.equals(clean, ignoreCase = true) }).take(max)
}

fun removeHistory(history: List<String>, term: String): List<String> = history.filter { it != term }

/** Comercios más repetidos (sin distinguir mayúsculas), completados con ideas generales hasta [max]. */
fun searchSuggestions(merchants: List<String>, max: Int = SUGGESTIONS_MAX): List<String> {
    val counts = LinkedHashMap<String, Pair<String, Int>>() // clave en minúsculas -> (primera forma escrita, veces)
    for (m in merchants) {
        val label = m.trim()
        if (label.isEmpty()) continue
        val key = label.lowercase()
        counts[key] = (counts[key]?.first ?: label) to ((counts[key]?.second ?: 0) + 1)
    }
    val top = counts.values.sortedWith(compareByDescending<Pair<String, Int>> { it.second }.thenBy { it.first }).map { it.first }
    val rest = DEFAULT_IDEAS.filter { it.lowercase() !in counts }
    return (top + rest).take(max)
}
