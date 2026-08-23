(function () {
  "use strict";

  var STORE_KEY = "az_personal_finance_v1";
  var SESSION_KEY = "az_finance_unlocked";
  var VERSION = 3;
  var BACKUP_FORMAT = "az-finance-encrypted-backup";
  var BACKUP_ITERATIONS = 310000;
  var DEFAULT_CATEGORIES = {
    income: [
      { id: "income-salary", name: "Salary", code: "SL" },
      { id: "income-business", name: "Business Income", code: "BI" },
      { id: "income-commission", name: "Commission", code: "CM" },
      { id: "income-investment", name: "Investment", code: "IV" },
      { id: "income-gift", name: "Gift", code: "GF" },
      { id: "income-other", name: "Other Income", code: "IN" }
    ],
    expense: [
      { id: "expense-food", name: "Food & Dining", code: "FD" },
      { id: "expense-transport", name: "Transportation", code: "TR" },
      { id: "expense-shopping", name: "Shopping", code: "SH" },
      { id: "expense-bills", name: "Bills & Utilities", code: "BU" },
      { id: "expense-housing", name: "Housing", code: "HO" },
      { id: "expense-healthcare", name: "Healthcare", code: "HC" },
      { id: "expense-education", name: "Education", code: "ED" },
      { id: "expense-travel", name: "Travel", code: "TV" },
      { id: "expense-entertainment", name: "Entertainment", code: "EN" },
      { id: "expense-family", name: "Family", code: "FM" },
      { id: "expense-mom-medicine", name: "MOM Medicine", code: "MM" },
      { id: "expense-dad", name: "DAD Expense", code: "DE" },
      { id: "expense-charity", name: "Charity", code: "CH" },
      { id: "expense-maid", name: "Maid", code: "MA" },
      { id: "expense-relative", name: "Relative", code: "RE" },
      { id: "expense-personal", name: "Personal", code: "PE" },
      { id: "expense-loan", name: "Loan Repayments", code: "LR", special: "loan" },
      { id: "expense-other", name: "Other Expenses", code: "OT" }
    ]
  };

  var data = loadStore();
  var currentMonth = new Date();
  currentMonth.setDate(1);
  var currentView = "home";
  var categoryManagerType = "expense";
  var confirmCallback = null;
  var toastTimer = null;
  var pendingBackupFile = null;
  var pendingEncryptedRestore = null;

  function $(id) {
    return document.getElementById(id);
  }

  function defaultStore() {
    return {
      version: VERSION,
      transactions: [],
      monthlyBudgets: {},
      categories: cloneDefaultCategories(),
      backupSafety: {
        initialBackupRequired: false,
        unbackedChanges: 0,
        lastBackupAt: "",
        lastChangeAt: ""
      },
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
      normalizeCategories(saved);
      normalizeBackupSafety(saved);
      return saved;
    } catch (error) {
      return defaultStore();
    }
  }

  function saveStore() {
    data.version = VERSION;
    localStorage.setItem(STORE_KEY, JSON.stringify(data));
  }

  function hasBackupRelevantData(store) {
    if (store.transactions.length || Object.keys(store.monthlyBudgets || {}).length) return true;
    return ["income", "expense"].some(function (type) {
      return (store.categories[type] || []).some(function (category) {
        var original = DEFAULT_CATEGORIES[type].find(function (item) { return item.id === category.id; });
        return !original || category.archived || category.name !== original.name;
      });
    });
  }

  function normalizeBackupSafety(store) {
    var safety = store.backupSafety && typeof store.backupSafety === "object" ? store.backupSafety : {};
    var isMigration = !store.backupSafety;
    store.backupSafety = {
      initialBackupRequired: Boolean(safety.initialBackupRequired || (isMigration && hasBackupRelevantData(store))),
      unbackedChanges: Math.max(0, Math.floor(Number(safety.unbackedChanges) || 0)),
      lastBackupAt: typeof safety.lastBackupAt === "string" ? safety.lastBackupAt : "",
      lastChangeAt: typeof safety.lastChangeAt === "string" ? safety.lastChangeAt : ""
    };
  }

  function backupIsRequired() {
    return Boolean(data.backupSafety.initialBackupRequired || data.backupSafety.unbackedChanges > 0);
  }

  function markBackupRequired() {
    data.backupSafety.unbackedChanges = Math.min(9999, data.backupSafety.unbackedChanges + 1);
    data.backupSafety.lastChangeAt = new Date().toISOString();
  }

  function markBackupSaved(savedAt) {
    data.backupSafety.initialBackupRequired = false;
    data.backupSafety.unbackedChanges = 0;
    data.backupSafety.lastBackupAt = savedAt || new Date().toISOString();
    saveStore();
    renderSettings();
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

  function formatBackupDate(dateString) {
    if (!dateString) return "Never";
    var date = new Date(dateString);
    if (Number.isNaN(date.getTime())) return "Unknown";
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit"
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

  function cloneDefaultCategories() {
    return JSON.parse(JSON.stringify(DEFAULT_CATEGORIES));
  }

  function categoryCodeFromName(name) {
    var words = String(name || "").trim().split(/\s+/).filter(Boolean);
    if (!words.length) return "CT";
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return (words[0][0] + words[1][0]).toUpperCase();
  }

  function normalizeCategoryItem(item, type) {
    if (typeof item === "string") {
      return {
        id: "legacy-" + type + "-" + uid(),
        name: item.trim(),
        code: categoryCodeFromName(item),
        archived: false,
        special: ""
      };
    }
    return {
      id: String(item && item.id || "custom-" + type + "-" + uid()),
      name: String(item && item.name || "Unnamed category").trim(),
      code: String(item && item.code || categoryCodeFromName(item && item.name)),
      archived: Boolean(item && item.archived),
      special: String(item && item.special || "")
    };
  }

  function normalizeCategories(store) {
    store.categories = store.categories || { income: [], expense: [] };
    ["income", "expense"].forEach(function (type) {
      var current = Array.isArray(store.categories[type]) ? store.categories[type].map(function (item) {
        return normalizeCategoryItem(item, type);
      }) : [];

      DEFAULT_CATEGORIES[type].forEach(function (defaultCategory) {
        var match = current.find(function (item) {
          return item.id === defaultCategory.id || item.name.toLowerCase() === defaultCategory.name.toLowerCase();
        });
        if (!match) {
          current.push(normalizeCategoryItem(defaultCategory, type));
        } else {
          if (!match.code) match.code = defaultCategory.code;
          if (defaultCategory.special) match.special = defaultCategory.special;
        }
      });
      store.categories[type] = current;
    });

    store.transactions.forEach(function (transaction) {
      var type = transaction.type === "income" ? "income" : "expense";
      var category = store.categories[type].find(function (item) {
        return transaction.categoryId && item.id === transaction.categoryId;
      }) || store.categories[type].find(function (item) {
        return item.name.toLowerCase() === String(transaction.category || "").toLowerCase();
      });
      if (!category) {
        category = normalizeCategoryItem(transaction.category || (type === "income" ? "Other Income" : "Other Expenses"), type);
        store.categories[type].push(category);
      }
      transaction.categoryId = category.id;
      transaction.category = category.name;
    });
  }

  function categoriesFor(type) {
    return data.categories[type === "income" ? "income" : "expense"];
  }

  function findCategory(type, id, name) {
    var list = categoriesFor(type);
    return list.find(function (item) { return id && item.id === id; }) || list.find(function (item) {
      return name && item.name.toLowerCase() === String(name).toLowerCase();
    });
  }

  function categoryForTransaction(transaction) {
    return findCategory(transaction.type, transaction.categoryId, transaction.category);
  }

  function isLoanCategory(type, id, name) {
    var category = findCategory(type, id, name);
    return Boolean(category && category.special === "loan");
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
    if (isLoanCategory(transaction.type, transaction.categoryId, transaction.category) && transaction.loan && transaction.loan.name) {
      return transaction.loan.name;
    }
    return transaction.description || transaction.category || "Transaction";
  }

  function transactionSubtitle(transaction) {
    var parts = [transaction.category, transaction.account];
    if (isLoanCategory(transaction.type, transaction.categoryId, transaction.category) && transaction.loan) {
      if (transaction.loan.term) parts.push(transaction.loan.term);
      if (transaction.loan.remark) parts.push(transaction.loan.remark);
    }
    return parts.filter(Boolean).join(" · ");
  }

  function renderTransactionItem(transaction) {
    var isIncome = transaction.type === "income";
    var sign = isIncome ? "+" : "−";
    var category = categoryForTransaction(transaction);
    var code = category ? category.code : categoryCodeFromName(transaction.category || (isIncome ? "Income" : "Expense"));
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
    var categoryId = $("categoryFilter").value;
    var filtered = data.transactions.filter(function (transaction) {
      if (type !== "all" && transaction.type !== type) return false;
      if (categoryId !== "all" && transaction.categoryId !== categoryId) return false;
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
    var activeCount = categoriesFor("income").filter(function (item) { return !item.archived; }).length +
      categoriesFor("expense").filter(function (item) { return !item.archived; }).length;
    var archivedCount = categoriesFor("income").filter(function (item) { return item.archived; }).length +
      categoriesFor("expense").filter(function (item) { return item.archived; }).length;
    $("categoryStatus").textContent = activeCount + " active" + (archivedCount ? " · " + archivedCount + " archived" : "");
    renderBackupSafety();
  }

  function renderBackupSafety() {
    var safety = data.backupSafety;
    var required = backupIsRequired();
    var hasRecords = hasBackupRelevantData(data);
    var card = $("backupSafetyCard");
    var count = safety.unbackedChanges;
    var status = "";
    var detail = "";

    card.classList.toggle("needs-backup", required);
    card.classList.toggle("backup-current", !required && Boolean(safety.lastBackupAt));
    $("backupNavBadge").classList.toggle("hidden", !required);
    $("backupButton").textContent = required ? "Back up now" : "Back up";

    if (required) {
      status = "Backup required";
      if (safety.initialBackupRequired && count) {
        detail = "Existing records and " + count + " new " + (count === 1 ? "change need" : "changes need") + " a backup.";
      } else if (safety.initialBackupRequired) {
        detail = "Existing records need a new encrypted backup.";
      } else {
        detail = count + " unbacked " + (count === 1 ? "change" : "changes") + ".";
      }
    } else if (safety.lastBackupAt) {
      status = "Backup up to date";
      detail = "No unbacked financial changes.";
    } else if (hasRecords) {
      status = "Create your first backup";
      detail = "These records have not been backed up from this app.";
    } else {
      status = "No backup needed yet";
      detail = "Add a transaction, then save an encrypted backup.";
    }

    $("backupSafetyTitle").textContent = status;
    $("backupSafetyDetail").textContent = detail;
    $("lastBackupLabel").textContent = safety.lastBackupAt ?
      "Last saved/shared: " + formatBackupDate(safety.lastBackupAt) :
      "Last saved/shared: Never";
  }

  function renderCategoryManager() {
    document.querySelectorAll("[data-category-type]").forEach(function (button) {
      button.classList.toggle("active", button.getAttribute("data-category-type") === categoryManagerType);
    });
    var list = categoriesFor(categoryManagerType);
    $("categoryList").innerHTML = list.map(function (category) {
      return [
        '<div class="category-manage-row ', category.archived ? "archived" : "", '">',
        '<span class="category-code">', escapeHtml(category.code), "</span>",
        '<span class="category-manage-copy"><strong>', escapeHtml(category.name), "</strong><small>",
        category.archived ? "Archived" : "Active",
        category.special === "loan" ? " · Loan detail fields" : "",
        "</small></span>",
        '<span class="category-row-actions">',
        '<button class="mini-action" type="button" data-category-edit="', escapeHtml(category.id), '">Rename</button>',
        '<button class="mini-action" type="button" data-category-toggle="', escapeHtml(category.id), '">',
        category.archived ? "Restore" : "Archive", "</button></span></div>"
      ].join("");
    }).join("");
    $("categoryModalTitle").textContent = categoryManagerType === "income" ? "Income categories" : "Expense categories";
  }

  function resetCategoryForm() {
    $("categoryForm").reset();
    $("categoryEditId").value = "";
    $("categoryError").textContent = "";
    $("categorySaveButton").textContent = "Add category";
    $("categoryCancelEdit").classList.add("hidden");
  }

  function openCategoryModal() {
    categoryManagerType = "expense";
    resetCategoryForm();
    renderCategoryManager();
    $("categoryModal").classList.remove("hidden");
    document.body.style.overflow = "hidden";
  }

  function closeCategoryModal() {
    $("categoryModal").classList.add("hidden");
    document.body.style.overflow = "";
    resetCategoryForm();
  }

  function setCategoryManagerType(type) {
    categoryManagerType = type === "income" ? "income" : "expense";
    resetCategoryForm();
    renderCategoryManager();
  }

  function startCategoryRename(id) {
    var category = findCategory(categoryManagerType, id);
    if (!category) return;
    $("categoryEditId").value = category.id;
    $("categoryName").value = category.name;
    $("categorySaveButton").textContent = "Save name";
    $("categoryCancelEdit").classList.remove("hidden");
    $("categoryName").focus();
  }

  function saveCategory(event) {
    event.preventDefault();
    var name = $("categoryName").value.trim().replace(/\s+/g, " ");
    var editId = $("categoryEditId").value;
    if (name.length < 2 || name.length > 40) {
      $("categoryError").textContent = "Use a category name between 2 and 40 characters.";
      return;
    }
    var duplicate = categoriesFor(categoryManagerType).find(function (category) {
      return category.id !== editId && category.name.toLowerCase() === name.toLowerCase();
    });
    if (duplicate) {
      $("categoryError").textContent = "This category name already exists.";
      return;
    }

    if (editId) {
      var category = findCategory(categoryManagerType, editId);
      if (!category) return;
      category.name = name;
      if (!category.special) category.code = categoryCodeFromName(name);
      data.transactions.forEach(function (transaction) {
        if (transaction.categoryId === category.id) transaction.category = name;
      });
      showToast("Category renamed · Backup required.");
    } else {
      categoriesFor(categoryManagerType).push({
        id: "custom-" + categoryManagerType + "-" + uid(),
        name: name,
        code: categoryCodeFromName(name),
        archived: false,
        special: ""
      });
      showToast("Category added · Backup required.");
    }
    markBackupRequired();
    saveStore();
    populateCategoryFilter();
    renderSettings();
    resetCategoryForm();
    renderCategoryManager();
  }

  function toggleCategoryArchive(id) {
    var category = findCategory(categoryManagerType, id);
    if (!category) return;
    if (!category.archived) {
      var activeCount = categoriesFor(categoryManagerType).filter(function (item) { return !item.archived; }).length;
      if (activeCount <= 1) {
        showToast("Keep at least one active category.");
        return;
      }
    }
    category.archived = !category.archived;
    markBackupRequired();
    saveStore();
    populateCategoryFilter();
    updateCategoryOptions($("transactionType").value, $("transactionCategory").value);
    renderSettings();
    renderCategoryManager();
    showToast((category.archived ? "Category archived" : "Category restored") + " · Backup required.");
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

  function updateCategoryOptions(type, selectedId) {
    var categories = categoriesFor(type).filter(function (category) {
      return !category.archived || category.id === selectedId;
    });
    $("transactionCategory").innerHTML = categories.map(function (category) {
      return '<option value="' + escapeHtml(category.id) + '">' + escapeHtml(category.name) + "</option>";
    }).join("");
    if (selectedId && categories.some(function (category) { return category.id === selectedId; })) {
      $("transactionCategory").value = selectedId;
    }
    toggleLoanFields();
  }

  function populateCategoryFilter() {
    var all = categoriesFor("income").concat(categoriesFor("expense"));
    var current = $("categoryFilter").value || "all";
    $("categoryFilter").innerHTML = '<option value="all">All categories</option>' + all.map(function (category) {
      return '<option value="' + escapeHtml(category.id) + '">' + escapeHtml(category.name) + (category.archived ? " (Archived)" : "") + "</option>";
    }).join("");
    if (current === "all" || all.some(function (category) { return category.id === current; })) {
      $("categoryFilter").value = current;
    }
  }

  function setTransactionType(type, selectedCategoryId) {
    $("transactionType").value = type;
    document.querySelectorAll(".segment").forEach(function (button) {
      button.classList.toggle("active", button.getAttribute("data-type") === type);
    });
    updateCategoryOptions(type, selectedCategoryId);
  }

  function toggleLoanFields() {
    var type = $("transactionType").value;
    var isLoan = type === "expense" && isLoanCategory(type, $("transactionCategory").value);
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
      setTransactionType(transaction.type, transaction.categoryId);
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
    var categoryId = $("transactionCategory").value;
    var category = findCategory(type, categoryId);
    var isLoan = type === "expense" && Boolean(category && category.special === "loan");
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
      categoryId: category.id,
      category: category.name,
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
    markBackupRequired();
    saveStore();
    closeTransactionModal();
    renderAll();
    showToast((existing ? "Transaction updated" : "Transaction saved") + " · Backup required.");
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
      markBackupRequired();
      saveStore();
      closeConfirm();
      closeTransactionModal();
      renderAll();
      showToast("Transaction deleted · Backup required.");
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
    markBackupRequired();
    saveStore();
    renderBudget();
    renderSettings();
    showToast((amount ? "Monthly budget saved" : "Monthly budget cleared") + " · Backup required.");
  }

  function fileNameDate() {
    return new Date().toISOString().slice(0, 10);
  }

  function fileNameTimestamp() {
    var now = new Date();
    var hours = String(now.getHours()).padStart(2, "0");
    var minutes = String(now.getMinutes()).padStart(2, "0");
    return todayString() + "-" + hours + minutes;
  }

  async function shareOrDownload(blob, fileName, title) {
    try {
      var file = new File([blob], fileName, { type: blob.type });
      if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ title: title, files: [file] });
        return true;
      }
    } catch (error) {
      if (error && error.name === "AbortError") return false;
    }
    var url = URL.createObjectURL(blob);
    var link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
    return true;
  }

  function backupPayload() {
    return {
      app: "AZ Personal Finance Tracker",
      version: VERSION,
      exportedAt: new Date().toISOString(),
      currency: "MMK",
      transactions: data.transactions,
      monthlyBudgets: data.monthlyBudgets,
      categories: data.categories,
      settings: { theme: data.settings.theme }
    };
  }

  function bytesToBase64(bytes) {
    var binary = "";
    var view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    for (var index = 0; index < view.length; index += 1) binary += String.fromCharCode(view[index]);
    return btoa(binary);
  }

  function base64ToBytes(value) {
    var binary = atob(String(value || ""));
    var bytes = new Uint8Array(binary.length);
    for (var index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return bytes;
  }

  async function deriveBackupKey(pin, salt, usages, iterations) {
    var rounds = Number(iterations || BACKUP_ITERATIONS);
    if (!Number.isInteger(rounds) || rounds < 100000 || rounds > 1000000) {
      throw new Error("Unsupported backup settings");
    }
    var keyMaterial = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(pin),
      "PBKDF2",
      false,
      ["deriveKey"]
    );
    return crypto.subtle.deriveKey(
      { name: "PBKDF2", salt: salt, iterations: rounds, hash: "SHA-256" },
      keyMaterial,
      { name: "AES-GCM", length: 256 },
      false,
      usages
    );
  }

  function resetBackupPinModal() {
    $("backupPinForm").reset();
    $("backupPinError").textContent = "";
    $("prepareBackupButton").classList.remove("hidden");
    $("prepareBackupButton").disabled = false;
    $("prepareBackupButton").textContent = "Prepare encrypted backup";
    $("saveEncryptedBackupButton").classList.add("hidden");
    $("backupReadyMessage").classList.add("hidden");
    pendingBackupFile = null;
  }

  function openBackupPinModal() {
    if (!window.crypto || !window.crypto.subtle) {
      showToast("Encrypted backup is not supported in this browser.");
      return;
    }
    resetBackupPinModal();
    $("backupPinModal").classList.remove("hidden");
    document.body.style.overflow = "hidden";
    setTimeout(function () { $("backupPin").focus(); }, 150);
  }

  function closeBackupPinModal() {
    $("backupPinModal").classList.add("hidden");
    document.body.style.overflow = "";
    resetBackupPinModal();
  }

  async function prepareEncryptedBackup(event) {
    event.preventDefault();
    var pin = $("backupPin").value;
    var confirmPin = $("backupPinConfirm").value;
    if (!/^[0-9]{6}$/.test(pin)) {
      $("backupPinError").textContent = "Use exactly six numbers.";
      return;
    }
    if (pin !== confirmPin) {
      $("backupPinError").textContent = "The backup PINs do not match.";
      return;
    }

    $("backupPinError").textContent = "";
    $("prepareBackupButton").disabled = true;
    $("prepareBackupButton").textContent = "Encrypting…";
    try {
      var salt = crypto.getRandomValues(new Uint8Array(16));
      var iv = crypto.getRandomValues(new Uint8Array(12));
      var key = await deriveBackupKey(pin, salt, ["encrypt"], BACKUP_ITERATIONS);
      var plaintext = new TextEncoder().encode(JSON.stringify(backupPayload()));
      var ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, key, plaintext);
      var container = {
        app: "AZ Personal Finance Tracker",
        format: BACKUP_FORMAT,
        formatVersion: 1,
        exportedAt: new Date().toISOString(),
        encryption: {
          algorithm: "AES-GCM",
          keyLength: 256,
          kdf: "PBKDF2",
          hash: "SHA-256",
          iterations: BACKUP_ITERATIONS,
          salt: bytesToBase64(salt),
          iv: bytesToBase64(iv)
        },
        ciphertext: bytesToBase64(ciphertext)
      };
      pendingBackupFile = {
        blob: new Blob([JSON.stringify(container)], { type: "application/octet-stream" }),
        name: "AZ-Finance-Encrypted-Backup-" + fileNameTimestamp() + ".azfinance"
      };
      $("prepareBackupButton").classList.add("hidden");
      $("saveEncryptedBackupButton").classList.remove("hidden");
      $("backupReadyMessage").classList.remove("hidden");
      $("backupPin").value = "";
      $("backupPinConfirm").value = "";
    } catch (error) {
      $("backupPinError").textContent = "The encrypted backup could not be prepared. Please try again.";
      $("prepareBackupButton").disabled = false;
      $("prepareBackupButton").textContent = "Prepare encrypted backup";
    }
  }

  async function savePreparedBackup() {
    if (!pendingBackupFile) return;
    var saved = await shareOrDownload(pendingBackupFile.blob, pendingBackupFile.name, "AZ Finance Encrypted Backup");
    if (!saved) return;
    markBackupSaved(new Date().toISOString());
    closeBackupPinModal();
    showToast("Backup saved/shared · Confirm iCloud sync in Files.");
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

  function applyRestoredBackup(restored, wasLegacy) {
    if (!restored || !Array.isArray(restored.transactions) || typeof restored.monthlyBudgets !== "object") {
      throw new Error("Invalid backup");
    }
    showConfirm(
      "Restore this backup?",
      "Current transactions, budgets and categories will be replaced. Your App PIN will stay unchanged." +
        (wasLegacy ? " This older backup file was not encrypted." : ""),
      "Restore",
      function () {
        var currentPinHash = data.settings.pinHash;
        var nextData = {
          version: VERSION,
          transactions: restored.transactions,
          monthlyBudgets: restored.monthlyBudgets || {},
          categories: restored.categories || null,
          backupSafety: {
            initialBackupRequired: false,
            unbackedChanges: 0,
            lastBackupAt: restored.exportedAt || new Date().toISOString(),
            lastChangeAt: ""
          },
          settings: {
            theme: restored.settings && restored.settings.theme ? restored.settings.theme : data.settings.theme,
            pinHash: currentPinHash
          }
        };
        normalizeCategories(nextData);
        data = nextData;
        applyTheme(data.settings.theme);
        saveStore();
        closeConfirm();
        populateCategoryFilter();
        updateCategoryOptions("expense");
        renderAll();
        showToast("Backup restored successfully.");
      }
    );
  }

  function openRestorePinModal(container) {
    pendingEncryptedRestore = container;
    $("restorePinForm").reset();
    $("restorePinError").textContent = "";
    $("restorePinModal").classList.remove("hidden");
    document.body.style.overflow = "hidden";
    setTimeout(function () { $("restorePin").focus(); }, 150);
  }

  function closeRestorePinModal() {
    $("restorePinModal").classList.add("hidden");
    document.body.style.overflow = "";
    $("restorePinForm").reset();
    $("restorePinError").textContent = "";
    pendingEncryptedRestore = null;
    $("restoreInput").value = "";
  }

  async function unlockEncryptedRestore(event) {
    event.preventDefault();
    var pin = $("restorePin").value;
    if (!/^[0-9]{6}$/.test(pin)) {
      $("restorePinError").textContent = "Enter the 6-digit PIN used for this backup.";
      return;
    }
    try {
      var container = pendingEncryptedRestore;
      if (!container || container.format !== BACKUP_FORMAT || !container.encryption || !container.ciphertext ||
        container.encryption.algorithm !== "AES-GCM" || container.encryption.kdf !== "PBKDF2") {
        throw new Error("Invalid encrypted backup");
      }
      var salt = base64ToBytes(container.encryption.salt);
      var iv = base64ToBytes(container.encryption.iv);
      var key = await deriveBackupKey(pin, salt, ["decrypt"], container.encryption.iterations);
      var plaintext = await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: iv },
        key,
        base64ToBytes(container.ciphertext)
      );
      var restored = JSON.parse(new TextDecoder().decode(plaintext));
      closeRestorePinModal();
      applyRestoredBackup(restored, false);
    } catch (error) {
      $("restorePinError").textContent = "Incorrect PIN or damaged backup file.";
      $("restorePin").value = "";
      $("restorePin").focus();
    }
  }

  function restoreBackup(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var restored = JSON.parse(reader.result);
        if (restored && restored.format === BACKUP_FORMAT) {
          openRestorePinModal(restored);
          return;
        }
        applyRestoredBackup(restored, true);
        $("restoreInput").value = "";
      } catch (error) {
        showToast("This file is not a valid AZ Finance backup.");
        $("restoreInput").value = "";
      }
    };
    reader.readAsText(file);
  }

  function clearFinancialData() {
    showConfirm("Delete all financial data?", "Every transaction and monthly budget will be permanently removed. Create a backup first if needed.", "Delete all", function () {
      data.transactions = [];
      data.monthlyBudgets = {};
      markBackupRequired();
      saveStore();
      closeConfirm();
      renderAll();
      showToast("All financial data deleted · Backup required.");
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
    $("categoryAction").addEventListener("click", openCategoryModal);
    document.querySelectorAll("[data-category-type]").forEach(function (button) {
      button.addEventListener("click", function () { setCategoryManagerType(button.getAttribute("data-category-type")); });
    });
    $("categoryForm").addEventListener("submit", saveCategory);
    $("categoryCancelEdit").addEventListener("click", resetCategoryForm);
    $("categoryList").addEventListener("click", function (event) {
      var editButton = event.target.closest("[data-category-edit]");
      var toggleButton = event.target.closest("[data-category-toggle]");
      if (editButton) startCategoryRename(editButton.getAttribute("data-category-edit"));
      if (toggleButton) toggleCategoryArchive(toggleButton.getAttribute("data-category-toggle"));
    });
    document.querySelectorAll("[data-close-categories]").forEach(function (element) {
      element.addEventListener("click", closeCategoryModal);
    });
    $("backupButton").addEventListener("click", openBackupPinModal);
    $("backupPinForm").addEventListener("submit", prepareEncryptedBackup);
    $("saveEncryptedBackupButton").addEventListener("click", savePreparedBackup);
    document.querySelectorAll("[data-close-backup-pin]").forEach(function (element) {
      element.addEventListener("click", closeBackupPinModal);
    });
    $("csvButton").addEventListener("click", exportCsv);
    $("restoreButton").addEventListener("click", function () { $("restoreInput").click(); });
    $("restoreInput").addEventListener("change", function () { restoreBackup($("restoreInput").files[0]); });
    $("restorePinForm").addEventListener("submit", unlockEncryptedRestore);
    document.querySelectorAll("[data-close-restore-pin]").forEach(function (element) {
      element.addEventListener("click", closeRestorePinModal);
    });
    $("clearDataButton").addEventListener("click", clearFinancialData);
    $("confirmCancel").addEventListener("click", closeConfirm);
    $("confirmAccept").addEventListener("click", function () {
      if (typeof confirmCallback === "function") confirmCallback();
    });
    document.addEventListener("keydown", function (event) {
      if (event.key !== "Escape") return;
      if (!$("transactionModal").classList.contains("hidden")) closeTransactionModal();
      if (!$("pinModal").classList.contains("hidden")) closePinModal();
      if (!$("categoryModal").classList.contains("hidden")) closeCategoryModal();
      if (!$("backupPinModal").classList.contains("hidden")) closeBackupPinModal();
      if (!$("restorePinModal").classList.contains("hidden")) closeRestorePinModal();
      if (!$("confirmModal").classList.contains("hidden")) closeConfirm();
    });
  }

  function init() {
    applyTheme(data.settings.theme);
    saveStore();
    populateCategoryFilter();
    updateCategoryOptions("expense");
    $("transactionDate").value = todayString();
    installEventListeners();
    renderAll();
    showLockIfNeeded();
    registerServiceWorker();

    var standalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone;
    if (backupIsRequired()) {
      setTimeout(function () {
        var count = data.backupSafety.unbackedChanges;
        showToast(count ? "Backup required: " + count + " unbacked " + (count === 1 ? "change." : "changes.") : "Backup required for existing records.");
      }, 900);
    } else if (!standalone && !localStorage.getItem("az_install_tip_seen")) {
      setTimeout(function () {
        showToast("Install on iPhone: Safari Share → Add to Home Screen.");
        localStorage.setItem("az_install_tip_seen", "true");
      }, 900);
    }
  }

  window.AZFinance = {
    saveTransaction: saveTransaction,
    backupIsRequired: backupIsRequired,
    getBackupSafety: function () {
      return JSON.parse(JSON.stringify(data.backupSafety));
    }
  };

  document.addEventListener("DOMContentLoaded", init);
})();
