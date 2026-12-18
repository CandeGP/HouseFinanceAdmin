package mx.finanzas.pareja.data

import kotlinx.datetime.LocalDate
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class NewTransactionIdTest {
    private fun tx() = NewTransaction(
        householdId = "h", ownerId = "u", merchant = "Café", amount = 45.0, occurredAt = LocalDate(2026, 12, 1),
    )

    @Test
    fun `el id se envia aunque Json no codifique valores por defecto`() {
        val json = Json { encodeDefaults = false }.encodeToString(NewTransaction.serializer(), tx())
        assertTrue(json, "\"id\":\"" in json)
    }

    @Test
    fun `cada gasto nuevo trae su propio id y sobrevive a guardarse y leerse`() {
        val a = tx()
        assertNotEquals(a.id, tx().id)
        val round = Json.decodeFromString(NewTransaction.serializer(), Json.encodeToString(NewTransaction.serializer(), a))
        assertEquals(a.id, round.id)
    }
}
