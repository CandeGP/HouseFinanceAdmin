package mx.finanzas.pareja

import kotlinx.datetime.Instant
import kotlinx.datetime.LocalDate
import mx.finanzas.pareja.data.CardBalanceCheck
import mx.finanzas.pareja.data.MsiInstallment
import mx.finanzas.pareja.data.NewCardBalanceCheck
import mx.finanzas.pareja.data.ManualPayment
import mx.finanzas.pareja.data.ManualPaymentPatch
import mx.finanzas.pareja.data.NewManualPayment
import mx.finanzas.pareja.data.Card
import mx.finanzas.pareja.data.CardEditPatch
import mx.finanzas.pareja.data.CardPatch
import mx.finanzas.pareja.data.CardCycleStatus
import mx.finanzas.pareja.data.CardPayment
import mx.finanzas.pareja.data.CardPaymentPatch
import mx.finanzas.pareja.data.LoanRepaymentPatch
import mx.finanzas.pareja.data.Category
import mx.finanzas.pareja.data.CategorySpend
import mx.finanzas.pareja.data.CycleEstimate
import mx.finanzas.pareja.data.Loan
import mx.finanzas.pareja.data.LoanRepayment
import mx.finanzas.pareja.data.NewLoan
import mx.finanzas.pareja.data.NewLoanRepayment
import mx.finanzas.pareja.data.NewCardPayment
import mx.finanzas.pareja.data.FinanceRepository
import mx.finanzas.pareja.data.Member
import mx.finanzas.pareja.data.MemberRole
import mx.finanzas.pareja.data.MonthSpend
import mx.finanzas.pareja.data.NewCard
import mx.finanzas.pareja.data.NewTransaction
import mx.finanzas.pareja.data.ImportInstallment
import mx.finanzas.pareja.data.ImportMovement
import mx.finanzas.pareja.data.ImportResult
import mx.finanzas.pareja.data.IngestResult
import mx.finanzas.pareja.data.StatementImportSummary
import mx.finanzas.pareja.data.Transaction
import mx.finanzas.pareja.data.TransactionPatch
import mx.finanzas.pareja.data.TxSource
import mx.finanzas.pareja.data.TxStatus

/** Doble en memoria de FinanceRepository, con registro de las escrituras. */
class FakeFinanceRepository : FinanceRepository {
    var userId: String? = null
    var members: MutableList<Member> = mutableListOf()
    var failWith: Exception? = null

    var cardList: List<Card> = emptyList()
    var categoryList: List<Category> = emptyList()
    val estimates: MutableMap<String, CycleEstimate> = mutableMapOf()
    var txList: MutableList<Transaction> = mutableListOf()

    val addedTransactions = mutableListOf<NewTransaction>()
    val updatedTransactions = mutableListOf<Pair<String, TransactionPatch>>()
    val deletedTransactions = mutableListOf<String>()
    val addedCards = mutableListOf<NewCard>()
    val archivedCards = mutableListOf<String>()
    val restoredCards = mutableListOf<String>()
    val editedCards = mutableListOf<Pair<String, CardEditPatch>>()
    val monthSpends: MutableMap<String, MonthSpend> = mutableMapOf()
    val budgetsSet = mutableListOf<Pair<String, Double?>>()
    var lastRange: Pair<LocalDate, LocalDate>? = null

    private fun failIfNeeded() {
        failWith?.let { throw it }
    }

    override suspend fun currentUserId(): String? = userId

    override suspend fun signIn(email: String, password: String) {
        failIfNeeded()
        userId = "u1"
    }

    override suspend fun signInWithGoogle(idToken: String, rawNonce: String) = signIn("google@test.mx", idToken)

    override suspend fun signUp(email: String, password: String) {
        failIfNeeded()
        userId = "u1"
    }

    override suspend fun signOut() {
        userId = null
    }

    /** Falla solo `members()` (la consulta que hace la app al abrir), sin afectar el resto. */
    var membersFailWith: Exception? = null

    override suspend fun members(): List<Member> {
        membersFailWith?.let { throw it }
        return members.toList()
    }

    override suspend fun createHousehold(name: String, displayName: String): String {
        failIfNeeded()
        members += Member("h1", requireNotNull(userId), MemberRole.ADMIN, displayName)
        return "h1"
    }

    override suspend fun createInvite(householdId: String): String = "ABC123XYZ0"

    override suspend fun acceptInvite(code: String, displayName: String): String {
        failIfNeeded()
        members += Member("h1", requireNotNull(userId), MemberRole.MEMBER, displayName)
        return "h1"
    }

    /** Códigos de invitación vigentes: código -> nombre del hogar. */
    val invites: MutableMap<String, String> = mutableMapOf()

    override suspend fun checkInvite(code: String): String? {
        failIfNeeded()
        return invites[code.trim().uppercase()]
    }

    override suspend fun categories(): List<Category> = categoryList

    /** Gasto del mes por id de categoría, y el presupuesto de quien consulta (individual). */
    val categorySpends: MutableMap<String, Double> = mutableMapOf()
    val categoryBudgets: MutableMap<String, Double> = mutableMapOf()
    /** Gasto de los dos por categoría; si no se indica, es igual al de quien consulta. */
    val categoryHouseholdSpends: MutableMap<String, Double> = mutableMapOf()
    val budgetCalls = mutableListOf<Pair<String, Double?>>()
    var lastCategorySpendRef: LocalDate? = null

    override suspend fun categoryMonthSpend(ref: LocalDate): List<CategorySpend> {
        failIfNeeded()
        lastCategorySpendRef = ref
        val start = LocalDate(ref.year, ref.monthNumber, 1)
        val end = LocalDate(ref.year, ref.monthNumber, 28)
        return categoryList.map {
            val spent = categorySpends[it.id] ?: 0.0
            val budget = categoryBudgets[it.id]
            CategorySpend(
                categoryId = it.id, monthStart = start, monthEnd = end, spent = spent,
                householdSpent = categoryHouseholdSpends[it.id] ?: spent, budget = budget,
                pct = budget?.let { b -> spent / b * 100 },
            )
        }
    }

    override suspend fun setCategoryBudget(id: String, amount: Double?) {
        failIfNeeded()
        budgetCalls += id to amount
        if (amount == null) categoryBudgets.remove(id) else categoryBudgets[id] = amount
    }

    val addedCategories = mutableListOf<String>()

    override suspend fun addCategory(householdId: String, name: String) {
        failIfNeeded()
        addedCategories += name
        categoryList = categoryList + Category("cat-new-${addedCategories.size}", name)
    }
    override suspend fun cards(): List<Card> = cardList

    override suspend fun addCard(card: NewCard) {
        failIfNeeded()
        addedCards += card
    }

    override suspend fun updateCard(id: String, patch: CardPatch) = Unit

    override suspend fun editCard(id: String, patch: CardEditPatch) {
        failIfNeeded()
        editedCards += id to patch
        cardList = cardList.map {
            if (it.id != id) it else it.copy(
                name = patch.name, bank = patch.bank, last4 = patch.last4, creditLimit = patch.creditLimit,
                cutoffDay = patch.cutoffDay, dueDay = patch.dueDay, monthlyBudget = patch.monthlyBudget,
                color = patch.color, kind = patch.kind, brand = patch.brand, hasCashback = patch.hasCashback,
            )
        }
    }

    override suspend fun setCardFrozen(id: String, frozen: Boolean) {
        cardList = cardList.map { if (it.id == id) it.copy(frozen = frozen) else it }
    }

    override suspend fun archiveCard(id: String) {
        archivedCards += id
        cardList = cardList.map { if (it.id == id) it.copy(archived = true) else it }
    }

    override suspend fun restoreCard(id: String) {
        restoredCards += id
        cardList = cardList.map { if (it.id == id) it.copy(archived = false) else it }
    }

    override suspend fun cycleEstimate(cardId: String, ref: LocalDate): CycleEstimate? = estimates[cardId]

    var msiInstallments: List<MsiInstallment> = emptyList()
    var msiScheduleFailWith: Exception? = null

    override suspend fun msiSchedule(ref: LocalDate, months: Int): List<MsiInstallment> {
        msiScheduleFailWith?.let { throw it }
        return msiInstallments
    }

    var balanceCheckList: MutableList<CardBalanceCheck> = mutableListOf()
    val addedBalanceChecks = mutableListOf<NewCardBalanceCheck>()

    override suspend fun balanceChecks(): List<CardBalanceCheck> = balanceCheckList.sortedByDescending { it.checkedOn }

    var balanceCheckFailWith: Exception? = null

    override suspend fun addBalanceCheck(check: NewCardBalanceCheck) {
        balanceCheckFailWith?.let { throw it }
        addedBalanceChecks += check
        balanceCheckList += CardBalanceCheck(
            id = "bc${addedBalanceChecks.size}", householdId = check.householdId, ownerId = check.ownerId,
            cardId = check.cardId, bankBalance = check.bankBalance, checkedOn = check.checkedOn,
        )
    }

    override suspend fun cardMonthSpend(cardId: String, ref: LocalDate): MonthSpend? = monthSpends[cardId]

    override suspend fun setCardBudget(id: String, amount: Double?) {
        budgetsSet += id to amount
        cardList = cardList.map { if (it.id == id) it.copy(monthlyBudget = amount) else it }
    }

    // ---- Pagos a tarjeta
    val cycleStatuses: MutableMap<String, CardCycleStatus> = mutableMapOf()
    var cardPaymentList: MutableList<CardPayment> = mutableListOf()
    val addedCardPayments = mutableListOf<NewCardPayment>()
    val deletedCardPayments = mutableListOf<String>()

    override suspend fun cardCycleStatus(cardId: String, ref: LocalDate): CardCycleStatus? = cycleStatuses[cardId]

    override suspend fun cardPayments(cardId: String, cutoff: LocalDate): List<CardPayment> =
        cardPaymentList.filter { it.cardId == cardId && it.cutoffDate == cutoff }

    /** Falla solo el registro de pagos a tarjeta (el resto del repositorio sigue funcionando). */
    var cardPaymentFailWith: Exception? = null

    override suspend fun addCardPayment(payment: NewCardPayment) {
        failIfNeeded()
        cardPaymentFailWith?.let { throw it }
        addedCardPayments += payment
    }

    val updatedCardPayments = mutableListOf<Pair<String, CardPaymentPatch>>()

    override suspend fun updateCardPayment(id: String, patch: CardPaymentPatch) {
        failIfNeeded()
        updatedCardPayments += id to patch
        cardPaymentList = cardPaymentList.map {
            if (it.id == id) {
                it.copy(amount = patch.amount, paidAt = patch.paidAt, method = patch.method, notes = patch.notes)
            } else it
        }.toMutableList()
    }

    override suspend fun deleteCardPayment(id: String) {
        failIfNeeded()
        deletedCardPayments += id
        cardPaymentList.removeAll { it.id == id }
    }

    override suspend fun transactions(from: LocalDate, to: LocalDate): List<Transaction> {
        lastRange = from to to
        return txList.filter { it.occurredAt in from..to }
    }

    override suspend fun transaction(id: String): Transaction? = txList.firstOrNull { it.id == id }

    override suspend fun addTransaction(tx: NewTransaction) {
        failIfNeeded()
        addedTransactions += tx
    }

    override suspend fun updateTransaction(id: String, patch: TransactionPatch) {
        failIfNeeded()
        updatedTransactions += id to patch
    }

    override suspend fun deleteTransaction(id: String) {
        deletedTransactions += id
        txList.removeAll { it.id == id }
    }

    // ---- Captura automática
    data class IngestCall(
        val householdId: String, val merchant: String, val amount: Double,
        val capturedAt: Instant, val cardLast4: String?, val source: TxSource, val raw: String?,
    )

    val ingestCalls = mutableListOf<IngestCall>()
    val confirmedTransactions = mutableListOf<Triple<String, String, String?>>() // id, cardId, categoryId

    override suspend fun ingestCapture(
        householdId: String, merchant: String, amount: Double, capturedAt: Instant,
        cardLast4: String?, source: TxSource, raw: String?,
    ): IngestResult {
        failIfNeeded()
        ingestCalls += IngestCall(householdId, merchant, amount, capturedAt, cardLast4, source, raw)
        return IngestResult(txId = "tx-${ingestCalls.size}", duplicate = false, resolvedCardId = null)
    }

    override suspend fun pendingTransactions(): List<Transaction> =
        txList.filter { it.status == TxStatus.PENDING_REVIEW }

    override suspend fun confirmTransaction(id: String, cardId: String, categoryId: String?) {
        failIfNeeded()
        confirmedTransactions += Triple(id, cardId, categoryId)
    }

    // ---- Estados de cuenta
    data class ImportCall(
        val cardId: String,
        val summary: StatementImportSummary,
        val movements: List<ImportMovement>,
        val installments: List<ImportInstallment>,
    )

    val importCalls = mutableListOf<ImportCall>()

    override suspend fun importStatement(
        cardId: String,
        summary: StatementImportSummary,
        movements: List<ImportMovement>,
        installments: List<ImportInstallment>,
    ): ImportResult {
        failIfNeeded()
        importCalls += ImportCall(cardId, summary, movements, installments)
        return ImportResult(movements.size, installments.size)
    }

    // ---- Pagos manuales y evidencias
    var paymentList: MutableList<ManualPayment> = mutableListOf()
    val addedPayments = mutableListOf<NewManualPayment>()
    val updatedPayments = mutableListOf<Pair<String, ManualPaymentPatch>>()
    val deletedPayments = mutableListOf<String>()
    val uploadedEvidence = mutableListOf<Triple<String, Int, String>>() // path, bytes, mime
    val deletedEvidence = mutableListOf<String>()
    var lastPaymentRange: Pair<Instant, Instant>? = null

    override suspend fun manualPayments(from: Instant, toExclusive: Instant): List<ManualPayment> {
        lastPaymentRange = from to toExclusive
        return paymentList.filter { it.paidAt >= from && it.paidAt < toExclusive }
    }

    override suspend fun payees(): List<String> = paymentList.mapNotNull { it.counterparty }

    override suspend fun manualPayment(id: String): ManualPayment? = paymentList.firstOrNull { it.id == id }

    override suspend fun addManualPayment(payment: NewManualPayment) {
        failIfNeeded()
        addedPayments += payment
    }

    override suspend fun updateManualPayment(id: String, patch: ManualPaymentPatch) {
        failIfNeeded()
        updatedPayments += id to patch
    }

    override suspend fun deleteManualPayment(id: String) {
        deletedPayments += id
        paymentList.removeAll { it.id == id }
    }

    // ---- Préstamos
    var loanList: MutableList<Loan> = mutableListOf()
    var loanRepaymentList: MutableList<LoanRepayment> = mutableListOf()
    val addedLoans = mutableListOf<NewLoan>()
    val addedLoanRepayments = mutableListOf<NewLoanRepayment>()
    val deletedLoans = mutableListOf<String>()
    val deletedLoanRepayments = mutableListOf<String>()

    override suspend fun loans(): List<Loan> = loanList.toList()
    override suspend fun loanRepayments(): List<LoanRepayment> = loanRepaymentList.toList()

    override suspend fun addLoan(loan: NewLoan) {
        failIfNeeded()
        addedLoans += loan
    }

    override suspend fun deleteLoan(id: String) {
        failIfNeeded()
        deletedLoans += id
        loanList.removeAll { it.id == id }
        loanRepaymentList.removeAll { it.loanId == id }
    }

    override suspend fun setLoanForgiven(id: String, forgiven: Boolean) {
        failIfNeeded()
        loanList = loanList.map {
            if (it.id == id) it.copy(forgivenAt = if (forgiven) Instant.parse("2026-10-16T12:00:00Z") else null) else it
        }.toMutableList()
    }

    override suspend fun addLoanRepayment(repayment: NewLoanRepayment) {
        failIfNeeded()
        addedLoanRepayments += repayment
    }

    val updatedLoanRepayments = mutableListOf<Pair<String, LoanRepaymentPatch>>()

    override suspend fun updateLoanRepayment(id: String, patch: LoanRepaymentPatch) {
        failIfNeeded()
        updatedLoanRepayments += id to patch
        loanRepaymentList = loanRepaymentList.map {
            if (it.id == id) {
                it.copy(amount = patch.amount, paidOn = patch.paidOn, method = patch.method, note = patch.note)
            } else it
        }.toMutableList()
    }

    override suspend fun deleteLoanRepayment(id: String) {
        failIfNeeded()
        deletedLoanRepayments += id
        loanRepaymentList.removeAll { it.id == id }
    }

    var allowanceShown = false
    override suspend fun showAllowance() = allowanceShown
    override suspend fun setShowAllowance(show: Boolean) {
        failIfNeeded()
        allowanceShown = show
    }

    var income: Double? = null
    override suspend fun monthlyIncome() = income
    override suspend fun setMonthlyIncome(amount: Double) {
        failIfNeeded()
        income = amount
    }

    var goalList: MutableList<mx.finanzas.pareja.data.SavingsGoal> = mutableListOf()
    var searchResults: List<mx.finanzas.pareja.data.Transaction> = emptyList()
    val searches = mutableListOf<String>()

    override suspend fun searchTransactions(text: String): List<mx.finanzas.pareja.data.Transaction> {
        failIfNeeded()
        searches += text
        return searchResults
    }

    override suspend fun savingsGoals() = goalList.toList()

    override suspend fun addSavingsGoal(goal: mx.finanzas.pareja.data.NewSavingsGoal) {
        failIfNeeded()
        goalList += mx.finanzas.pareja.data.SavingsGoal("g${goalList.size + 1}", goal.householdId, goal.ownerId, goal.name, goal.targetAmount, 0.0, goal.dueOn)
    }

    override suspend fun setGoalSaved(id: String, saved: Double) {
        failIfNeeded()
        goalList = goalList.map { if (it.id == id) it.copy(savedAmount = saved) else it }.toMutableList()
    }

    override suspend fun deleteSavingsGoal(id: String) {
        failIfNeeded()
        goalList.removeAll { it.id == id }
    }

    override suspend fun uploadEvidence(path: String, bytes: ByteArray, mimeType: String) {
        uploadedEvidence += Triple(path, bytes.size, mimeType)
    }

    override suspend fun deleteEvidence(path: String) {
        deletedEvidence += path
    }

    override suspend fun evidenceUrl(path: String): String = "https://signed.test/$path"
}
