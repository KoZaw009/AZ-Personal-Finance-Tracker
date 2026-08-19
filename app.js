(function () {
  "use strict";

  var STORE_KEY = "az_personal_finance_v1";
  var SESSION_KEY = "az_finance_unlocked";
  var VERSION = 1;
  var INCOME_CATEGORIES = [
    "Salary",
    "Business Income",
    "Commission",
    "Investment",
    "Gift",
    "Other Income"
  ];
  var EXPENSE_CATEGORIES = [
    "Food & Dining",
    "Transportation",
    "Shopping",
    "Bills & Utilities",
    "Housing",
    "Healthcare",
    "Education",
    "Travel",
    "Entertainment",
    "Family",
    "MOM Medicine",
    "DAD Expense",
    "Loan Repayments",
    "Other Expenses"
  ];
  var CATEGORY_CODES = {
    "Salary": "SL",
    "Business Income": "BI",
    "Commission": "CM",
    "Investment": "IV",
    "Gift": "GF",
    "Other Income": "IN",
    "Food & Dining": "FD",
    "Transportation": "TR",
    "Shopping": "SH",
    "Bills & Utilities": "BU",
    "Housing": "HO",
    "Healthcare": "HC",
    "Education": "ED",
    "Travel": "TV",
    "Entertainment": "EN",
    "Family": "FM",
    "MOM Medicine": "MM",
    "DAD Expense": "DE",
    "Loan Repayments": "LR",
    "Other Expenses": "OT"
  };

  var data = loadStore();
  var currentMonth = new Date();
  currentMonth.setDate(1);
  var currentView = "home";
  var confirmCallback = null;
  var toastTimer = null;

  function $(id) {
    return document.getElementById(id);
  }

  function defaultStore() {
    return {
      version: VERSION,
      transactions: [],
      monthlyBudgets: {},
      settings: {
        theme: "light",
        pinHash: ""
      }
    };
  }

  function loadStore() {
    try {
      var saved = JSON.parse(localStorage.getItem(STORE_KEY));
      if (!saved || !Array.isArray(saved.transactions)) return defaultStore();
      saved.monthlyBudgets = saved.monthlyBudgets || {};
      saved.settings = saved.settings || {};
      saved.settings.theme = saved.settings.theme || "light";
      saved.settings.pinHash = saved.settings.pinHash || "";
      return saved;
    } catch (error) {
      return defaultStore();
    }
  }

  function saveStore() {
    data.version = VERSION;
    localStorage.setItem(STORE_KEY, JSON.stringify(data));
  }

  function todayString() {
    var now = new Date();
    var month = String(now.getMonth() + 1).padStart(2, "0");
    var day = String(now.getDate()).padStart(2, "0");
    return now.getFullYear() + "-" + month + "-" + day;
  }

  function monthKey(date) {
    var month = String(date.getMonth() + 1).padStart(2, "0");
    return date.getFullYear() + "-" + month;
  }

  function transactionMonthKey(transaction) {
    return String(transaction.date || "").slice(0, 7);
  }

  function formatMonth(date) {
    return new Intl.DateTimeFormat("en-US", {
      month: "long",
      year: "numeric"
    }).format(date);
  }

  function formatDate(dateString) {
    if (!dateString) return "";
    var parts = dateString.split("-");
    var date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric"
    }).format(date);
  }

  function formatMMK(value) {
    var number = Math.round(Number(value) || 0);
    var sign = number < 0 ? "-" : "";
    return sign + Math.abs(number).toLocaleString("en-US") + " MMK";
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function uid() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }
    return Date.now().toString(36) + Math.random().toString(36).slice(2);
  }

  function monthlyTransactions() {
    var key = monthKey(currentMonth);
    return data.transactions.filter(function (transaction) {
      return transactionMonthKey(transaction) === key;
    });
  }

  function totalsFor(list) {
    return list.reduce(function (totals, transaction) {
      var amount = Number(transaction.amount) || 0;
      if (transaction.type === "income") totals.income += amount;
      else totals.expense += amount;
      return totals;
    }, { income: 0, expense: 0 });
  }

  function categoryTotals(list) {
    return list.reduce(function (totals, transaction) {
      if (transaction.type !== "expense") return totals;
      var category = transaction.category || "Other Expenses";
      totals[category] = (totals[category] || 0) + (Number(transaction.amount) || 0);
      return totals;
    }, {});
  }

  function sortedTransactions(list) {
    return list.slice().sort(function (a, b) {
      var dateCompare = String(b.date).localeCompare(String(a.date));
      if (dateCompare !== 0) return dateCompare;
      return Number(b.updatedAt || b.createdAt || 0) - Number(a.updatedAt || a.createdAt || 0);
    });
  }

  function transactionTitle(transaction) {
    if (transaction.category === "Loan Repayments" && transaction.loan && transaction.loan.name) {
      return transaction.loan.name;
    }
    return transaction.description || transaction.category || "Transaction";
  }

  function transactionSubtitle(transaction) {
    var parts = [transaction.category, transaction.account];
    if (transaction.category === "Loan Repayments" && transaction.loan) {
      if (transaction.loan.term) parts.push(transaction.loan.term);
      if (transaction.loan.remark) parts.push(transaction.loan.remark);
    }
    return parts.filter(Boolean).join(" · ");
  }

  function renderTransactionItem(transaction) {
    var isIncome = transaction.type === "income";
    var sign = isIncome ? "+" : "−";
    var code = CATEGORY_CODES[transaction.category] || (isIncome ? "IN" : "EX");
    return [
      '<button class="transaction-item" type="button" data-edit-id="', escapeHtml(transaction.id), '">',
      '<span class="transaction-icon ', isIncome ? "income" : "", '">', escapeHtml(code), "</span>",
      '<span class="transaction-copy"><strong>', escapeHtml(transactionTitle(transaction)), "</strong>",
      "<span>", escapeHtml(transactionSubtitle(transaction)), "</span></span>",
      '<span class="transaction-amount"><strong class="', isIncome ? "income" : "", '">',
      sign, formatMMK(transaction.amount), "</strong><span>", escapeHtml(formatDate(transaction.date)), "</span></span>",
      "</button>"
    ].join("");
  }

  function renderHome() {
    var list = monthlyTransactions();
    var totals = totalsFor(list);
    var net = totals.income - totals.expense;
    $("monthLabel").textContent = formatMonth(currentMonth);
    $("netBalance").textContent = formatMMK(net);
    $("incomeTotal").textContent = formatMMK(totals.income);
    $("expenseTotal").textContent = formatMMK(totals.expense);
    $("balanceStatus").textContent = net > 0 ? "Positive" : net < 0 ? "Deficit" : "Balanced";
    $("balanceStatus").classList.toggle("negative", net < 0);

    var categories = categoryTotals(list);
    var entries = Object.keys(categories).map(function (category) {
      return [category, categories[category]];
    }).sort(function (a, b) {
      return b[1] - a[1];
    });
    var expenseTotal = totals.expense || 1;
    $("categoryBreakdown").innerHTML = entries.slice(0, 6).map(function (entry) {
      var percent = Math.max(2, Math.round((entry[1] / expenseTotal) * 100));
      return [
        '<div class="category-row"><div class="category-row-top"><strong>',
        escapeHtml(entry[0]), "</strong><span>", formatMMK(entry[1]),
        '</span></div><div class="bar-track"><div class="bar-fill" style="--width:',
        percent, '%"></div></div></div>'
      ].join("");
    }).join("");
    $("categoryEmpty").classList.toggle("hidden", entries.length > 0);
    $("categoryBreakdown").classList.toggle("hidden", entries.length === 0);

    var recent = sortedTransactions(list).slice(0, 5);
    $("recentTransactions").innerHTML = recent.map(renderTransactionItem).join("");
    $("recentEmpty").classList.toggle("hidden", recent.length > 0);
  }

  function renderTransactions() {
    var query = $("transactionSearch").value.trim().toLowerCase();
    var type = $("typeFilter").value;
    var category = $("categoryFilter").value;
    var filtered = data.transactions.filter(function (transaction) {
      if (type !== "all" && transaction.type !== type) return false;
      if (category !== "all" && transaction.category !== category) return false;
      if (!query) return true;
      var loan = transaction.loan || {};
      var haystack = [
        transaction.description,
        transaction.notes,
        transaction.category,
        transaction.account,
        loan.name,
        loan.description,
        loan.term,
        loan.remark
      ].join(" ").toLowerCase();
      return haystack.indexOf(query) !== -1;
    });
    var sorted = sortedTransactions(filtered);
    $("allTransactions").innerHTML = sorted.map(renderTransactionItem).join("");
    $("transactionsEmpty").classList.toggle("hidden", sorted.length > 0);
  }

  function renderBudget() {
    var list = monthlyTransactions();
    var totals = totalsFor(list);
    var budget = Number(data.monthlyBudgets[monthKey(currentMonth)]) || 0;
    var spent = totals.expense;
    var remaining = Math.max(0, budget - spent);
    var percent = budget > 0 ? Math.round((spent / budget) * 100) : 0;
    $("budgetPercent").textContent = Math.min(percent, 999) + "%";
    $("budgetRemaining").textContent = budget > 0 ? formatMMK(remaining) : "Not set";
    $("budgetSpent").textContent = formatMMK(spent);
    $("budgetLimitLabel").textContent = formatMMK(budget);
    $("budgetAmount").value = budget || "";
    $("budgetRing").style.borderTopColor = percent > 100 ? "var(--expense)" : "var(--gold)";

    var categories = categoryTotals(list);
    var entries = Object.keys(categories).map(function (category) {
      return [category, categories[category]];
    }).sort(function (a, b) {
      return b[1] - a[1];
    });
    if (!entries.length) {
      $("budgetCategories").innerHTML = '<div class="empty-state"><strong>No spending recorded</strong><p>Category progress will appear after you add expenses.</p></div>';
      return;
    }
    var base = budget || spent || 1;
    $("budgetCategories").innerHTML = entries.map(function (entry) {
      var rowPercent = Math.min(100, Math.max(2, Math.round((entry[1] / base) * 100)));
      return [
        '<div class="category-row"><div class="category-row-top"><strong>',
        escapeHtml(entry[0]), "</strong><span>", formatMMK(entry[1]),
        '</span></div><div class="bar-track"><div class="bar-fill" style="--width:',
        rowPercent, '%"></div></div></div>'
      ].join("");
    }).join("");
  }

  function renderSettings() {
    var hasPin = Boolean(data.settings.pinHash);
    $("pinStatus").textContent = hasPin ? "4-digit PIN is enabled" : "No PIN is set";
    $("pinAction").textContent = hasPin ? "Change" : "Set PIN";
    $("removePinButton").classList.toggle("hidden", !hasPin);
  }

  function renderAll() {
    renderHome();
    renderTransactions();
    renderBudget();
    renderSettings();
    bindDynamicButtons();
  }

  function bindDynamicButtons() {
    document.querySelectorAll("[data-edit-id]").forEach(function (button) {
      button.addEventListener("click", function () {
        openTransactionModal(null, button.getAttribute("data-edit-id"));
      });
    });
  }

  function setView(view) {
    currentView = view;
    document.querySelectorAll(".view").forEach(function (section) {
      section.classList.toggle("active", section.id === "view-" + view);
    });
    document.querySelectorAll(".nav-item").forEach(function (button) {
      button.classList.toggle("active", button.getAttribute("data-view") === view);
    });
    if (view === "transactions") renderTransactions();
    if (view === "budget") renderBudget();
    if (view === "settings") renderSettings();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function updateCategoryOptions(type, selected) {
    var categories = type === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    $("transactionCategory").innerHTML = categories.map(function (category) {
      return '<option value="' + escapeHtml(category) + '">' + escapeHtml(category) + "</option>";
    }).join("");
    if (selected && categories.indexOf(selected) !== -1) $("transactionCategory").value = selected;
    toggleLoanFields();
  }

  function populateCategoryFilter() {
    var all = INCOME_CATEGORIES.concat(EXPENSE_CATEGORIES);
    $("categoryFilter").innerHTML = '<option value="all">All categories</option>' + all.map(function (category) {
      return '<option value="' + escapeHtml(category) + '">' + escapeHtml(category) + "</option>";
    }).join("");
  }

  function setTransactionType(type, selectedCategory) {
    $("transactionType").value = type;
    document.querySelectorAll(".segment").forEach(function (button) {
      button.classList.toggle("active", button.getAttribute("data-type") === type);
    });
    updateCategoryOptions(type, selectedCategory);
  }

  function toggleLoanFields() {
    var isLoan = $("transactionType").value === "expense" && $("transactionCategory").value === "Loan Repayments";
    $("loanFields").classList.toggle("hidden", !isLoan);
    $("standardFields").classList.toggle("hidden", isLoan);
    $("loanName").required = isLoan;
    $("transactionDescription").required = !isLoan;
  }

  function resetTransactionForm(type) {
    $("transactionForm").reset();
    $("transactionId").value = "";
    $("transactionDate").value = todayString();
    $("transactionAccount").value = "Cash";
    $("transactionError").textContent = "";
    $("deleteTransaction").classList.add("hidden");
    $("modalTitle").textContent = "Add transaction";
    setTransactionType(type || "expense");
  }

  function openTransactionModal(type, id) {
    resetTransactionForm(type || "expense");
    if (id) {
      var transaction = data.transactions.find(function (item) { return item.id === id; });
      if (!transaction) return;
      $("transactionId").value = transaction.id;
      $("transactionAmount").value = transaction.amount;
      $("transactionDate").value = transaction.date;
      $("transactionAccount").value = transaction.account || "Cash";
      setTransactionType(transaction.type, transaction.category);
      $("transactionDescription").value = transaction.description || "";
      $("transactionNotes").value = transaction.notes || "";
      var loan = transaction.loan || {};
      $("loanName").value = loan.name || "";
      $("loanDescription").value = loan.description || "";
      $("loanTerm").value = loan.term || "";
      $("loanRemark").value = loan.remark || "";
      $("modalTitle").textContent = "Edit transaction";
      $("deleteTransaction").classList.remove("hidden");
      toggleLoanFields();
    }
    $("transactionModal").classList.remove("hidden");
    document.body.style.overflow = "hidden";
    setTimeout(function () { $("transactionAmount").focus(); }, 180);
  }

  function closeTransactionModal() {
    $("transactionModal").classList.add("hidden");
    document.body.style.overflow = "";
  }

  function saveTransaction(event) {
    event.preventDefault();
    var id = $("transactionId").value;
    var type = $("transactionType").value;
    var amount = Math.round(Number($("transactionAmount").value));
    var date = $("transactionDate").value;
    var account = $("transactionAccount").value;
    var category = $("transactionCategory").value;
    var isLoan = type === "expense" && category === "Loan Repayments";
    var description = $("transactionDescription").value.trim();
    var loanName = $("loanName").value.trim();

    if (!amount || amount <= 0 || !date || !category) {
      $("transactionError").textContent = "Enter a valid amount, date and category.";
      return;
    }
    if (isLoan && !loanName) {
      $("transactionError").textContent = "Enter a name for this loan repayment.";
      return;
    }
    if (!isLoan && !description) {
      $("transactionError").textContent = "Enter a description.";
      return;
    }

    var existing = id ? data.transactions.find(function (item) { return item.id === id; }) : null;
    var transaction = {
      id: id || uid(),
      type: type,
      amount: amount,
      date: date,
      account: account,
      category: category,
      description: isLoan ? "" : description,
      notes: isLoan ? "" : $("transactionNotes").value.trim(),
      loan: isLoan ? {
        name: loanName,
        description: $("loanDescription").value.trim(),
        term: $("loanTerm").value.trim(),
        remark: $("loanRemark").value.trim()
      } : null,
      createdAt: existing ? existing.createdAt : Date.now(),
      updatedAt: Date.now()
    };

    if (existing) {
      data.transactions = data.transactions.map(function (item) {
        return item.id === id ? transaction : item;
      });
    } else {
      data.transactions.push(transaction);
    }
    saveStore();
    closeTransactionModal();
    renderAll();
    showToast(existing ? "Transaction updated." : "Transaction saved.");
  }

  function showConfirm(title, message, actionLabel, callback) {
    $("confirmTitle").textContent = title;
    $("confirmMessage").textContent = message;
    $("confirmAccept").textContent = actionLabel || "Delete";
    confirmCallback = callback;
    $("confirmModal").classList.remove("hidden");
  }

  function closeConfirm() {
    $("confirmModal").classList.add("hidden");
    confirmCallback = null;
  }

  function requestDeleteTransaction() {
    var id = $("transactionId").value;
    if (!id) return;
    showConfirm("Delete transaction?", "This entry will be permanently removed from this device.", "Delete", function () {
      data.transactions = data.transactions.filter(function (item) { return item.id !== id; });
      saveStore();
      closeConfirm();
      closeTransactionModal();
      renderAll();
      showToast("Transaction deleted.");
    });
  }

  function applyTheme(theme) {
    data.settings.theme = theme === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", data.settings.theme);
    document.querySelector('meta[name="theme-color"]').setAttribute("content", data.settings.theme === "dark" ? "#091124" : "#0b1736");
  }

  function toggleTheme() {
    applyTheme(data.settings.theme === "dark" ? "light" : "dark");
    saveStore();
  }

  async function hashPin(pin) {
    var bytes = new TextEncoder().encode("AZ-Finance:" + pin);
    var hash = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(hash)).map(function (byte) {
      return byte.toString(16).padStart(2, "0");
    }).join("");
  }

  function openPinModal() {
    $("pinForm").reset();
    $("pinError").textContent = "";
    $("pinModalTitle").textContent = data.settings.pinHash ? "Change your PIN" : "Set a 4-digit PIN";
    $("removePinButton").classList.toggle("hidden", !data.settings.pinHash);
    $("pinModal").classList.remove("hidden");
    document.body.style.overflow = "hidden";
  }

  function closePinModal() {
    $("pinModal").classList.add("hidden");
    document.body.style.overflow = "";
  }

  async function savePin(event) {
    event.preventDefault();
    var pin = $("newPin").value;
    var confirmPin = $("confirmPin").value;
    if (!/^[0-9]{4}$/.test(pin)) {
      $("pinError").textContent = "Use exactly four numbers.";
      return;
    }
    if (pin !== confirmPin) {
      $("pinError").textContent = "The PINs do not match.";
      return;
    }
    data.settings.pinHash = await hashPin(pin);
    sessionStorage.setItem(SESSION_KEY, "true");
    saveStore();
    closePinModal();
    renderSettings();
    showToast("App PIN enabled.");
  }

  function removePin() {
    showConfirm("Remove app PIN?", "The tracker will open without asking for a PIN.", "Remove", function () {
      data.settings.pinHash = "";
      sessionStorage.removeItem(SESSION_KEY);
      saveStore();
      closeConfirm();
      closePinModal();
      renderSettings();
      showToast("App PIN removed.");
    });
  }

  function showLockIfNeeded() {
    var shouldLock = data.settings.pinHash && sessionStorage.getItem(SESSION_KEY) !== "true";
    $("lockScreen").classList.toggle("hidden", !shouldLock);
    $("lockScreen").setAttribute("aria-hidden", shouldLock ? "false" : "true");
    if (shouldLock) setTimeout(function () { $("unlockPin").focus(); }, 150);
  }

  async function unlockApp(event) {
    event.preventDefault();
    var hash = await hashPin($("unlockPin").value);
    if (hash !== data.settings.pinHash) {
      $("unlockError").textContent = "Incorrect PIN. Please try again.";
      $("unlockPin").value = "";
      $("unlockPin").focus();
      return;
    }
    sessionStorage.setItem(SESSION_KEY, "true");
    $("unlockError").textContent = "";
    $("lockScreen").classList.add("hidden");
    $("lockScreen").setAttribute("aria-hidden", "true");
  }

  function saveBudget(event) {
    event.preventDefault();
    var amount = Math.max(0, Math.round(Number($("budgetAmount").value) || 0));
    data.monthlyBudgets[monthKey(currentMonth)] = amount;
    saveStore();
    renderBudget();
    showToast(amount ? "Monthly budget saved." : "Monthly budget cleared.");
  }

  function fileNameDate() {
    return new Date().toISOString().slice(0, 10);
  }

  async function shareOrDownload(blob, fileName, title) {
    try {
      var file = new File([blob], fileName, { type: blob.type });
      if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ title: title, files: [file] });
        return;
      }
    } catch (error) {
      if (error && error.name === "AbortError") return;
    }
    var url = URL.createObjectURL(blob);
    var link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  function createBackup() {
    var backup = {
      app: "AZ Personal Finance Tracker",
      version: VERSION,
      exportedAt: new Date().toISOString(),
      currency: "MMK",
      transactions: data.transactions,
      monthlyBudgets: data.monthlyBudgets,
      settings: { theme: data.settings.theme }
    };
    var blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    shareOrDownload(blob, "AZ-Finance-Backup-" + fileNameDate() + ".json", "AZ Finance Backup");
  }

  function csvCell(value) {
    return '"' + String(value == null ? "" : value).replace(/"/g, '""') + '"';
  }

  function exportCsv() {
    var headers = [
      "Date", "Type", "Amount MMK", "Category", "Account", "Description", "Notes",
      "Loan Name", "Loan Description", "Loan Term", "Loan Remark"
    ];
    var rows = sortedTransactions(data.transactions).map(function (transaction) {
      var loan = transaction.loan || {};
      return [
        transaction.date,
        transaction.type,
        transaction.amount,
        transaction.category,
        transaction.account,
        transaction.description,
        transaction.notes,
        loan.name,
        loan.description,
        loan.term,
        loan.remark
      ].map(csvCell).join(",");
    });
    var csv = "\ufeff" + headers.map(csvCell).join(",") + "\n" + rows.join("\n");
    var blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    shareOrDownload(blob, "AZ-Finance-Transactions-" + fileNameDate() + ".csv", "AZ Finance Transactions");
  }

  function restoreBackup(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var restored = JSON.parse(reader.result);
        if (!restored || !Array.isArray(restored.transactions) || typeof restored.monthlyBudgets !== "object") {
          throw new Error("Invalid backup");
        }
        showConfirm("Restore this backup?", "Current transactions and budgets will be replaced. Your app PIN will stay unchanged.", "Restore", function () {
          data.transactions = restored.transactions;
          data.monthlyBudgets = restored.monthlyBudgets || {};
          if (restored.settings && restored.settings.theme) applyTheme(restored.settings.theme);
          saveStore();
          closeConfirm();
          renderAll();
          showToast("Backup restored successfully.");
        });
      } catch (error) {
        showToast("This file is not a valid AZ Finance backup.");
      } finally {
        $("restoreInput").value = "";
      }
    };
    reader.readAsText(file);
  }

  function clearFinancialData() {
    showConfirm("Delete all financial data?", "Every transaction and monthly budget will be permanently removed. Create a backup first if needed.", "Delete all", function () {
      data.transactions = [];
      data.monthlyBudgets = {};
      saveStore();
      closeConfirm();
      renderAll();
      showToast("All financial data deleted.");
    });
  }

  function showToast(message) {
    clearTimeout(toastTimer);
    $("toast").textContent = message;
    $("toast").classList.add("show");
    toastTimer = setTimeout(function () {
      $("toast").classList.remove("show");
    }, 2800);
  }

  function registerServiceWorker() {
    if ("serviceWorker" in navigator) {
      window.addEventListener("load", function () {
        navigator.serviceWorker.register("service-worker.js", { scope: "./" }).catch(function () {});
      });
    }
  }

  function installEventListeners() {
    document.querySelectorAll(".nav-item").forEach(function (button) {
      button.addEventListener("click", function () { setView(button.getAttribute("data-view")); });
    });
    document.querySelectorAll("[data-nav]").forEach(function (button) {
      button.addEventListener("click", function () { setView(button.getAttribute("data-nav")); });
    });
    document.querySelectorAll("[data-open-transaction]").forEach(function (button) {
      button.addEventListener("click", function () { openTransactionModal(button.getAttribute("data-open-transaction")); });
    });
    $("quickAdd").addEventListener("click", function () { openTransactionModal("expense"); });
    $("themeToggle").addEventListener("click", toggleTheme);
    $("monthPrev").addEventListener("click", function () {
      currentMonth.setMonth(currentMonth.getMonth() - 1);
      renderHome();
      renderBudget();
      bindDynamicButtons();
    });
    $("monthNext").addEventListener("click", function () {
      currentMonth.setMonth(currentMonth.getMonth() + 1);
      renderHome();
      renderBudget();
      bindDynamicButtons();
    });
    document.querySelectorAll(".segment").forEach(function (button) {
      button.addEventListener("click", function () { setTransactionType(button.getAttribute("data-type")); });
    });
    $("transactionCategory").addEventListener("change", toggleLoanFields);
    $("transactionForm").addEventListener("submit", saveTransaction);
    $("deleteTransaction").addEventListener("click", requestDeleteTransaction);
    document.querySelectorAll("[data-close-modal]").forEach(function (element) {
      element.addEventListener("click", closeTransactionModal);
    });
    $("transactionSearch").addEventListener("input", function () { renderTransactions(); bindDynamicButtons(); });
    $("typeFilter").addEventListener("change", function () { renderTransactions(); bindDynamicButtons(); });
    $("categoryFilter").addEventListener("change", function () { renderTransactions(); bindDynamicButtons(); });
    $("budgetForm").addEventListener("submit", saveBudget);
    $("pinAction").addEventListener("click", openPinModal);
    $("pinForm").addEventListener("submit", savePin);
    $("removePinButton").addEventListener("click", removePin);
    document.querySelectorAll("[data-close-pin]").forEach(function (element) {
      element.addEventListener("click", closePinModal);
    });
    $("unlockForm").addEventListener("submit", unlockApp);
    $("backupButton").addEventListener("click", createBackup);
    $("csvButton").addEventListener("click", exportCsv);
    $("restoreButton").addEventListener("click", function () { $("restoreInput").click(); });
    $("restoreInput").addEventListener("change", function () { restoreBackup($("restoreInput").files[0]); });
    $("clearDataButton").addEventListener("click", clearFinancialData);
    $("confirmCancel").addEventListener("click", closeConfirm);
    $("confirmAccept").addEventListener("click", function () {
      if (typeof confirmCallback === "function") confirmCallback();
    });
    document.addEventListener("keydown", function (event) {
      if (event.key !== "Escape") return;
      if (!$("transactionModal").classList.contains("hidden")) closeTransactionModal();
      if (!$("pinModal").classList.contains("hidden")) closePinModal();
      if (!$("confirmModal").classList.contains("hidden")) closeConfirm();
    });
  }

  function init() {
    applyTheme(data.settings.theme);
    populateCategoryFilter();
    updateCategoryOptions("expense");
    $("transactionDate").value = todayString();
    installEventListeners();
    renderAll();
    showLockIfNeeded();
    registerServiceWorker();

    var standalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone;
    if (!standalone && !localStorage.getItem("az_install_tip_seen")) {
      setTimeout(function () {
        showToast("Install on iPhone: Safari Share → Add to Home Screen.");
        localStorage.setItem("az_install_tip_seen", "true");
      }, 900);
    }
  }

  window.AZFinance = {
    saveTransaction: saveTransaction
  };

  document.addEventListener("DOMContentLoaded", init);
})();
