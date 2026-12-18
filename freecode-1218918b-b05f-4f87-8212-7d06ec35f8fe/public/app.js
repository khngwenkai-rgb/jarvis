(function () {
  "use strict";

  var STORAGE_KEY = "jarvis.console.v1";
  var C = 2 * Math.PI * 78;

  var els = {
    clock: document.getElementById("header-clock"),
    date: document.getElementById("header-date"),
    salutation: document.getElementById("salutation"),
    watch: document.getElementById("greeting-watch"),
    stageSub: document.getElementById("stage-sub"),
    transcript: document.getElementById("transcript"),
    commandForm: document.getElementById("command-form"),
    commandInput: document.getElementById("command-input"),
    inlineMic: document.getElementById("inline-mic"),
    orb: document.getElementById("voice-orb"),
    orbLabel: document.getElementById("orb-label"),
    coreShell: document.getElementById("core-shell"),
    voiceState: document.getElementById("voice-state"),
    voiceToggle: document.getElementById("voice-toggle"),
    taskList: document.getElementById("task-list"),
    taskForm: document.getElementById("task-form"),
    taskInput: document.getElementById("task-input"),
    taskCount: document.getElementById("task-count"),
    noteList: document.getElementById("note-list"),
    noteForm: document.getElementById("note-form"),
    noteInput: document.getElementById("note-input"),
    noteCount: document.getElementById("note-count"),
    briefWeekday: document.getElementById("brief-weekday"),
    briefDay: document.getElementById("brief-day"),
    briefMonth: document.getElementById("brief-month"),
    briefSummary: document.getElementById("brief-summary"),
    briefNext: document.getElementById("brief-next"),
    nextTaskTitle: document.getElementById("next-task-title"),
    completeNext: document.getElementById("complete-next"),
    briefButton: document.getElementById("brief-button"),
    focusTime: document.getElementById("focus-time"),
    focusState: document.getElementById("focus-state"),
    focusDial: document.getElementById("focus-dial"),
    focusProgress: document.getElementById("focus-progress"),
    focusToggle: document.getElementById("focus-toggle"),
    focusToggleLabel: document.getElementById("focus-toggle-label"),
    focusReset: document.getElementById("focus-reset"),
    helpDialog: document.getElementById("help-dialog"),
    helpOpen: document.getElementById("help-open"),
    helpClose: document.getElementById("help-close"),
    toast: document.getElementById("toast"),
    durations: document.querySelectorAll(".focus-durations button")
  };

  var state = loadState();
  state.tasks.concat(state.notes).forEach(function (item) {
    if (!item.updatedAt) item.updatedAt = item.createdAt || Date.now();
  });
  state.syncCode = state.syncCode || "";
  var focus = {
    total: (state.focusMinutes || 25) * 60,
    remaining: (state.focusMinutes || 25) * 60,
    running: false,
    endAt: 0,
    complete: false,
    timer: 0
  };
  var recognition = null;
  var listening = false;
  var toastTimer = 0;

  /* ---------- Storage ---------- */
  function loadState() {
    var defaults = {
      tasks: [
        { id: id(), title: "Plan tomorrow’s priorities", createdAt: today(), done: false },
        { id: id(), title: "Review the Q3 numbers", createdAt: today(), done: false },
        { id: id(), title: "Draft a note to the team", createdAt: tomorrow(), done: false }
      ],
      notes: [
        { id: id(), text: "Prototype the brass ring idea after the sprint review.", createdAt: Date.now() }
      ],
      transcript: [],
      voice: false,
      focusMinutes: 25
    };
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaults;
      var saved = JSON.parse(raw);
      return {
        tasks: Array.isArray(saved.tasks) ? saved.tasks : defaults.tasks,
        notes: Array.isArray(saved.notes) ? saved.notes : defaults.notes,
        transcript: Array.isArray(saved.transcript) ? saved.transcript : [],
        voice: Boolean(saved.voice),
        syncCode: typeof saved.syncCode === "string" ? saved.syncCode : "",
        focusMinutes: [15, 25, 50].indexOf(saved.focusMinutes) > -1 ? saved.focusMinutes : 25
      };
    } catch (err) {
      return defaults;
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        tasks: state.tasks,
        notes: state.notes,
        transcript: state.transcript.slice(-40),
        voice: state.voice,
        syncCode: state.syncCode,
        focusMinutes: state.focusMinutes
      }));
    } catch (err) {
      /* storage may be unavailable; the console still works for this session */
    }
  }

  function id() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }
  function today() {
    var d = new Date();
    d.setHours(9, 0, 0, 0);
    return d.getTime();
  }
  function tomorrow() {
    return today() + 86400000;
  }

  /* ---------- Clock and greeting ---------- */
  function dayPart() {
    var h = new Date().getHours();
    if (h < 5) return { greeting: "Good night", watch: "Night watch" };
    if (h < 12) return { greeting: "Good morning", watch: "Morning watch" };
    if (h < 18) return { greeting: "Good afternoon", watch: "Afternoon watch" };
    return { greeting: "Good evening", watch: "Evening watch" };
  }

  function updateClock() {
    var now = new Date();
    els.clock.textContent = now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    els.date.textContent = now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
    els.briefWeekday.textContent = now.toLocaleDateString("en-GB", { weekday: "long" });
    els.briefDay.textContent = String(now.getDate());
    els.briefMonth.textContent = now.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  }

  function openTasks() {
    return state.tasks.filter(function (t) { return !t.done && !t.deletedAt; });
  }

  function liveTasks() {
    return state.tasks.filter(function (t) { return !t.deletedAt; });
  }

  function liveNotes() {
    return state.notes.filter(function (n) { return !n.deletedAt; });
  }

  function describeDay() {
    var open = openTasks().length;
    var done = liveTasks().length - open;
    var notes = liveNotes().length;
    var parts = [];
    if (open === 0) {
      parts.push("The agenda is clear.");
    } else if (open === 1) {
      parts.push("One item is on your list.");
    } else {
      parts.push(open + " items are on your list.");
    }
    if (done > 0) parts.push(done + " complete.");
    parts.push(notes === 0 ? "No notes yet." : notes === 1 ? "One note is held." : notes + " notes are held.");
    return parts.join(" ");
  }

  /* ---------- Rendering ---------- */
  function renderTasks() {
    var open = openTasks();
    var visible = liveTasks();
    els.taskList.textContent = "";
    if (visible.length === 0) {
      var empty = document.createElement("li");
      empty.className = "task-empty";
      empty.textContent = "Nothing here yet. Add the first thing on your mind.";
      els.taskList.appendChild(empty);
    } else {
      var nextId = open.length ? open[0].id : null;
      visible.forEach(function (task) {
        var li = document.createElement("li");
        li.className = "task-item" + (task.done ? " is-done" : "");

        var check = document.createElement("input");
        check.type = "checkbox";
        check.className = "task-check";
        check.checked = task.done;
        check.setAttribute("aria-label", (task.done ? "Mark “" : "Complete “") + task.title + "”");
        check.addEventListener("change", function () {
          task.done = check.checked;
          task.updatedAt = Date.now();
          saveState();
          renderTasks();
          syncTouched();
          toast(check.checked ? "Marked complete: " + task.title : "Reopened: " + task.title);
        });

        var body = document.createElement("div");
        body.className = "task-body";
        var title = document.createElement("span");
        title.className = "task-title";
        title.textContent = task.title;
        var meta = document.createElement("span");
        meta.className = "task-meta";
        meta.textContent = relativeDay(task.createdAt) + (task.done ? " · done" : " · open");
        if (task.id === nextId) {
          var flag = document.createElement("span");
          flag.className = "task-flag";
          flag.textContent = "next";
          meta.appendChild(flag);
        }
        body.appendChild(title);
        body.appendChild(meta);

        var del = document.createElement("button");
        del.type = "button";
        del.className = "task-delete";
        del.setAttribute("aria-label", "Remove “" + task.title + "”");
        del.innerHTML = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V5h6v2M7 7l1 12h8l1-12M10 11v5M14 11v5"/></svg>';
        del.addEventListener("click", function () {
          task.deletedAt = Date.now();
          task.updatedAt = Date.now();
          saveState();
          renderTasks();
          syncTouched();
          toast("Removed: " + task.title);
        });

        li.appendChild(check);
        li.appendChild(body);
        li.appendChild(del);
        els.taskList.appendChild(li);
      });
    }

    var count = openTasks().length;
    els.taskCount.textContent = count + (count === 1 ? " open" : " open");
    renderBrief();
  }

  function renderBrief() {
    var open = openTasks();
    els.briefSummary.textContent = describeDay() + (open.length ? " Start with “" + open[0].title + "”." : "");
    if (open.length) {
      els.briefNext.classList.remove("is-empty");
      els.nextTaskTitle.textContent = open[0].title;
      els.completeNext.textContent = "";
      els.completeNext.setAttribute("aria-label", "Mark complete: " + open[0].title);
      var box = document.createElement("span");
      box.className = "text-action-check";
      box.setAttribute("aria-hidden", "true");
      box.innerHTML = '<svg class="icon" viewBox="0 0 24 24"><path d="m5 12.5 4.2 4L19 7"/></svg>';
      els.completeNext.appendChild(box);
      els.completeNext.appendChild(document.createTextNode(" Mark complete"));
    } else {
      els.briefNext.classList.add("is-empty");
      els.nextTaskTitle.textContent = "The agenda is clear";
      els.completeNext.textContent = "Add the next thing";
    }
    var dp = dayPart();
    els.salutation.textContent = dp.greeting + ".";
    els.watch.textContent = dp.watch;
    els.stageSub.textContent = describeDay() + (open.length ? " Ready when you are." : " It’s a good moment to plan.");
  }

  function renderNotes() {
    var notes = liveNotes();
    els.noteList.textContent = "";
    if (notes.length === 0) {
      var empty = document.createElement("p");
      empty.className = "note-empty";
      empty.textContent = "No field notes yet. Capture the first one below.";
      els.noteList.appendChild(empty);
    } else {
      notes.slice().reverse().forEach(function (note) {
        var item = document.createElement("div");
        item.className = "note-item";
        var p = document.createElement("p");
        p.className = "note-text";
        p.textContent = note.text;
        var time = document.createElement("span");
        time.className = "note-time";
        time.textContent = noteStamp(note.createdAt);
        var del = document.createElement("button");
        del.type = "button";
        del.className = "note-delete";
        del.setAttribute("aria-label", "Delete note");
        del.innerHTML = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V5h6v2M7 7l1 12h8l1-12"/></svg>';
        del.addEventListener("click", function () {
          note.deletedAt = Date.now();
          note.updatedAt = Date.now();
          saveState();
          renderNotes();
          renderBrief();
          syncTouched();
          toast("Note deleted");
        });
        item.appendChild(p);
        item.appendChild(time);
        item.appendChild(del);
        els.noteList.appendChild(item);
      });
    }
    els.noteCount.textContent = notes.length + (notes.length === 1 ? " entry" : " entries");
  }

  function relativeDay(ts) {
    var d = new Date(ts);
    var now = new Date();
    var start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    var then = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    var diff = Math.round((start - then) / 86400000);
    if (diff <= 0) return "added today";
    if (diff === 1) return "added yesterday";
    return "added " + d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  }

  function noteStamp(ts) {
    return relativeDay(ts) + " · " + new Date(ts).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  }

  /* ---------- Transcript ---------- */
  function appendMessage(role, text, actions, options) {
    var msg = document.createElement("div");
    msg.className = "msg msg--" + role;
    var roleEl = document.createElement("span");
    roleEl.className = "msg-role";
    roleEl.textContent = role === "user" ? "You" : "Jarvis";
    var body = document.createElement("div");
    var p = document.createElement("p");
    p.className = "msg-text";
    p.textContent = text;
    body.appendChild(p);
    if (actions && actions.length) {
      var row = document.createElement("div");
      row.className = "msg-actions";
      actions.forEach(function (action) {
        var b = document.createElement("button");
        b.type = "button";
        b.className = "msg-action";
        b.textContent = action.label;
        b.addEventListener("click", function () {
          if (action.prefill) {
            els.commandInput.value = action.command;
            els.commandInput.focus();
          } else {
            runCommand(action.command, true);
          }
        });
        row.appendChild(b);
      });
      body.appendChild(row);
    }
    msg.appendChild(roleEl);
    msg.appendChild(body);
    els.transcript.appendChild(msg);
    els.transcript.scrollTop = els.transcript.scrollHeight;

    if (!options || options.persist !== false) {
      state.transcript.push({ role: role, text: text, time: Date.now() });
      if (state.transcript.length > 40) state.transcript = state.transcript.slice(-40);
      saveState();
    }
  }

  function renderTranscript() {
    els.transcript.textContent = "";
    if (state.transcript.length === 0) {
      seedWelcome();
      return;
    }
    state.transcript.forEach(function (m) {
      var msg = document.createElement("div");
      msg.className = "msg msg--" + m.role;
      var roleEl = document.createElement("span");
      roleEl.className = "msg-role";
      roleEl.textContent = m.role === "user" ? "You" : "Jarvis";
      var body = document.createElement("div");
      var p = document.createElement("p");
      p.className = "msg-text";
      p.textContent = m.text;
      body.appendChild(p);
      msg.appendChild(roleEl);
      msg.appendChild(body);
      els.transcript.appendChild(msg);
    });
    els.transcript.scrollTop = els.transcript.scrollHeight;
  }

  function seedWelcome() {
    var open = openTasks();
    var line = open.length
      ? "All systems nominal. You have " + open.length + (open.length === 1 ? " open item" : " open items") + " on the agenda, beginning with “" + open[0].title + "”."
      : "All systems nominal. The agenda is clear — say “add task” whenever something lands.";
    appendMessage("assistant", line, [
      { label: "Brief me", command: "brief me" },
      { label: "What can you do?", command: "help" }
    ]);
    appendMessage("assistant", "Everything you add stays in this browser. Tap the core to talk, or type a command.", null, { persist: true });
  }

  /* ---------- Intent matching ---------- */
  function normalize(text) {
    return text.toLowerCase().replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/[^a-z0-9' ]+/g, " ").replace(/\s+/g, " ").trim();
  }

  function fuzzyTask(query) {
    var q = normalize(query);
    var best = null;
    var bestScore = 0;
    state.tasks.forEach(function (task) {
      var title = normalize(task.title);
      if (title === q) {
        best = task;
        bestScore = 100;
        return;
      }
      if (title.indexOf(q) > -1 || q.indexOf(title) > -1) {
        var score = 60 + Math.min(q.length, title.length) / 10;
        if (score > bestScore) { best = task; bestScore = score; }
        return;
      }
      var qWords = q.split(" ").filter(Boolean);
      var hits = qWords.filter(function (w) { return title.indexOf(w) > -1; }).length;
      var score2 = qWords.length ? (hits / qWords.length) * 50 : 0;
      if (score2 > bestScore && hits > 0) { best = task; bestScore = score2; }
    });
    return bestScore >= 30 ? best : null;
  }

  function extract(patterns, text) {
    for (var i = 0; i < patterns.length; i++) {
      var m = text.match(patterns[i]);
      if (m && m[1] && m[1].trim()) return m[1].trim().replace(/^["'].*["']$/, function (s) { return s.slice(1, -1); });
    }
    return null;
  }

  function addTask(title) {
    title = title.replace(/^to /, "").replace(/[.]+$/, "").trim();
    if (!title) return false;
    state.tasks.push({ id: id(), title: title.charAt(0).toUpperCase() + title.slice(1), createdAt: Date.now(), done: false });
    saveState();
    renderTasks();
    return true;
  }

  function addNote(text) {
    text = text.trim().replace(/[.]+$/, "");
    if (!text) return false;
    state.notes.push({ id: id(), text: text.charAt(0).toUpperCase() + text.slice(1) + ".", createdAt: Date.now() });
    saveState();
    renderNotes();
    renderBrief();
    return true;
  }

  function completeTask(task) {
    task.done = true;
    saveState();
    renderTasks();
  }

  function removeTask(task) {
    state.tasks = state.tasks.filter(function (t) { return t.id !== task.id; });
    saveState();
    renderTasks();
  }

  function reply(text, actions) {
    appendMessage("assistant", text, actions);
    speak(text);
  }

  /* ---------- Commands ---------- */
  function runCommand(raw, skipUserEcho) {
    var text = (raw || "").trim();
    if (!text) return;
    if (!skipUserEcho) {
      appendMessage("user", text);
    }
    var n = normalize(text);
    var result;

    if (/^(clear|reset|wipe) (the )?(chat|conversation|transcript)$/.test(n) || n === "clear") {
      state.transcript = [];
      saveState();
      els.transcript.textContent = "";
      seedWelcome();
      return;
    }

    if (/^(help|commands|what can you do|what do you do|how do you work)$/.test(n) || n.indexOf("what can you do") > -1) {
      reply(
        "I keep the day in order: tasks, notes, a focus timer and a briefing. Say “add task …”, “done …”, “note …”, “focus 25”, “brief me”, or “what time is it”. Everything is listed in operator’s notes."
      );
      openHelp();
      return;
    }

    if (/^(brief( me|ing)?|give me (the |a |my )?brief(ing)?|rundown|daily brief(ing)?|what'?s? on my plate|my day|catch me up|status report)$/.test(n) || /\b(brief me|daily briefing|catch me up|on my plate)\b/.test(n)) {
      var open = openTasks();
      var done = state.tasks.length - open.length;
      var lines = [];
      lines.push(open.length ? "Here’s your briefing. " + open.length + (open.length === 1 ? " item open" : " items open") + (done ? ", " + done + " complete." : ".") : "Agenda is clear — nothing open.");
      if (open.length) {
        var top = open.slice(0, 3).map(function (t, i) { return (i + 1) + ". " + t.title; }).join(" ");
        lines.push("Next up: " + top + (open.length > 3 ? ". Plus " + (open.length - 3) + " more." : "."));
      }
      lines.push(state.notes.length ? state.notes.length + (state.notes.length === 1 ? " note is held." : " notes are held.") : "No notes held.");
      lines.push("Focus is " + (focus.running ? "running" : focus.complete ? "complete" : "ready") + " at " + state.focusMinutes + " minutes.");
      reply(lines.join(" "), open.length ? [
        { label: "Mark next complete", command: "done " + open[0].title },
        { label: "Show agenda", command: "show tasks" }
      ] : [{ label: "Add a task", command: "add task " }]);
      return;
    }

    // Add task
    var taskText = extract([
      /^(?:add|new|create) (?:a |an )?task(?: (?:to|called|named))? ?[:\-]? ?(.+)$/,
      /^(?:remind me|reminder) (?:to |about )?(.+)$/,
      /^task ?[:\-] ?(.+)$/,
      /^(?:add|note down) (?:this )?(.+)$/
    ], n);
    if (taskText || /^add task$/.test(n)) {
      if (!taskText) {
        reply("What should I add? Type it after “add task”, or use the agenda form below.");
        els.taskInput.focus();
        return;
      }
      addTask(taskText);
      reply("Added to the agenda: " + taskText + ".", [{ label: "Show agenda", command: "show tasks" }]);
      return;
    }

    // Complete task
    var doneText = extract([
      /^(?:done|complete|completed|finish|finished|tick off|check off) ?[:\-]? ?(.+)$/,
      /^mark (.+?) (?:as )?(?:done|complete|completed)$/,
      /^(?:i |i'?ve )?(?:finished|completed) (.+)$/
    ], n);
    if (doneText || /^(done|complete|finish)$/.test(n)) {
      if (!doneText) {
        reply("Which one? Name it after “done”, for example “done review the Q3 numbers”.");
        return;
      }
      var match = fuzzyTask(doneText);
      if (!match) {
        reply("I couldn’t find “" + doneText + "” on the agenda. Say “show tasks” to see what’s there.", [{ label: "Show agenda", command: "show tasks" }]);
        return;
      }
      if (match.done) {
        reply("“" + match.title + "” is already complete.");
        return;
      }
      completeTask(match);
      var remaining = openTasks().length;
      reply("Done: " + match.title + ". " + (remaining ? remaining + " left open." : "Agenda clear."), remaining ? [
        { label: "Brief me", command: "brief me" }
      ] : [{ label: "Start focus", command: "start focus 25" }]);
      return;
    }

    // Remove task
    var removeText = extract([
      /^(?:remove|delete|drop|forget) (?:the )?task ?[:\-]? ?(.+)$/,
      /^(?:remove|delete|drop) (.+)$/
    ], n);
    if (removeText) {
      var target = fuzzyTask(removeText);
      if (!target) {
        reply("I couldn’t find a task matching “" + removeText + "”.");
        return;
      }
      removeTask(target);
      reply("Removed: " + target.title + ".");
      return;
    }

    // Notes
    var noteText = extract([
      /^(?:note|remember|jot down|capture|write down)(?: that| this)? ?[:\-]? ?(.+)$/,
      /^make a note (?:that |about )?(.+)$/
    ], n);
    if (noteText || /^(note|remember)$/.test(n)) {
      if (!noteText) {
        reply("I’m listening. Say “note” followed by the thought, or use the field notes field.");
        els.noteInput.focus();
        return;
      }
      addNote(noteText);
      reply("Noted. " + state.notes.length + (state.notes.length === 1 ? " entry in field notes." : " entries in field notes."), [{ label: "See the note", command: "show notes" }]);
      return;
    }

    // Focus control
    if (/(pause|hold) (the )?(focus|timer)/.test(n)) {
      if (focus.running) {
        pauseFocus();
        reply("Focus paused at " + clockFormat(focus.remaining) + ".");
      } else {
        reply(focus.complete ? "The session is already complete. Reset it or start a fresh one." : "The timer isn’t running. Say “focus 25” to begin.");
      }
      return;
    }
    if (/(resume|continue|unpause) (the )?(focus|timer)/.test(n) || n === "resume") {
      if (!focus.running && focus.remaining > 0) {
        startFocus();
        reply("Back on. " + clockFormat(focus.remaining) + " remaining.");
      } else {
        reply(focus.running ? "Focus is already running." : "Nothing to resume. Say “focus 25” to begin.");
      }
      return;
    }
    if (/(stop|end|cancel|abandon) (the )?(focus|timer|session)/.test(n)) {
      stopFocus();
      reply("Session stopped. The timer is reset and ready.");
      return;
    }
    if (/(reset) (the )?(focus|timer)/.test(n)) {
      resetFocus(state.focusMinutes);
      reply("Timer reset to " + state.focusMinutes + " minutes.");
      return;
    }
    var focusMatch = n.match(/^(?:start )?(?:a )?focus(?: (?:for|of|session))? ?(\d{1,2})? ?(?:minutes?|min)?$/) ||
      n.match(/^(?:start )?(?:a )?(\d{1,2})[ -]?minute (?:focus|timer|session)$/) ||
      n.match(/^(?:set )?(?:a )?timer (?:for )?(\d{1,2}) ?(?:minutes?|min)$/);
    if (focusMatch) {
      var mins = focusMatch[1] ? parseInt(focusMatch[1], 10) : state.focusMinutes;
      if (!mins || mins < 1 || mins > 120) {
        reply("Give me a length between 1 and 120 minutes.");
        return;
      }
      state.focusMinutes = [15, 25, 50].indexOf(mins) > -1 ? mins : state.focusMinutes;
      resetFocus(mins);
      startFocus();
      reply("Focus session started: " + mins + " minutes. I’ll keep the clock.");
      return;
    }

    // Time and date
    if (/(what time|current time|the time|time is it)/.test(n)) {
      reply("It’s " + new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) + " on " + new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }) + ".");
      return;
    }
    if (/(what.*date|today'?s date|what day)/.test(n)) {
      reply("Today is " + new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) + ".");
      return;
    }

    // Navigation
    if (/(show|open|see|view|list) (me )?(my )?(tasks|agenda|list|to ?do)/.test(n)) {
      var o = openTasks();
      if (!o.length) {
        reply("The agenda is empty. Add something whenever you’re ready.", [{ label: "Add a task", command: "add task " }]);
      } else {
        reply("Agenda: " + o.map(function (t, i) { return (i + 1) + ". " + t.title; }).join(" ") + ".");
      }
      scrollToSection("tasks");
      return;
    }
    if (/(show|open|see|view|list) (me )?(my )?(notes|field notes)/.test(n)) {
      reply(state.notes.length ? "Field notes: " + state.notes.map(function (x, i) { return (i + 1) + ". " + x.text; }).join(" ") : "No notes held yet.", null);
      scrollToSection("notes");
      return;
    }
    if (/(show|open|go to|view) (the )?(focus|timer)/.test(n)) {
      scrollToSection("focus");
      reply("Focus is " + (focus.running ? "running with " + clockFormat(focus.remaining) + " left." : focus.complete ? "complete and ready to reset." : "ready at " + state.focusMinutes + " minutes."));
      return;
    }

    if (/^(hi|hello|hey|hello jarvis|hey jarvis|good morning|good afternoon|good evening|good night)\b/.test(n)) {
      reply(dayPart().greeting + ". " + (openTasks().length ? openTasks().length + " items open. " : "Agenda clear. ") + "How can I help?", [
        { label: "Brief me", command: "brief me" },
        { label: "Start focus", command: "start focus 25" }
      ]);
      return;
    }
    if (/(thank you|thanks|cheers|appreciate)/.test(n)) {
      reply(["At your service.", "Always.", "That’s what I’m here for."][Math.floor(Math.random() * 3)]);
      return;
    }
    if (/(who are you|what are you|are you (an? )?ai|are you real)/.test(n)) {
      reply("I’m JARVIS — a local command console, not a language model. I read commands on this device and keep your tasks, notes and focus timer. No account, no cloud.");
      return;
    }
    if (/(weather|forecast|news|stock|email|calendar|search the web|internet)/.test(n)) {
      reply("That’s beyond this console: I have no network connection or external accounts. I can still manage the agenda, notes, briefings and focus.");
      return;
    }
    if (/(what'?s? (up|happening)|how are you|status|systems)/.test(n)) {
      reply("All systems nominal. " + describeDay(), [{ label: "Brief me", command: "brief me" }]);
      return;
    }

    // Fallback
    var suggestion = fuzzyTask(n);
    if (suggestion && !suggestion.done) {
      reply("I heard something close to “" + suggestion.title + "”. If you meant to close it, say “done " + suggestion.title + "”.", [
        { label: "Mark complete", command: "done " + suggestion.title }
      ]);
      return;
    }
    reply("There’s no reasoning model behind this console, so open questions aren’t my strong suit. Try “brief me”, “add task …”, “done …”, “note …”, “focus 25”, or “what time is it”.", [
      { label: "What can you do?", command: "help" },
      { label: "Add a task", command: "add task " }
    ]);
  }

  function scrollToSection(id) {
    var node = document.getElementById(id);
    if (node) node.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  /* ---------- Tasks and notes forms ---------- */
  els.taskForm.addEventListener("submit", function (e) {
    e.preventDefault();
    var value = els.taskInput.value.trim();
    if (!value) return;
    addTask(value);
    els.taskInput.value = "";
    toast("Added to the agenda");
  });

  els.noteForm.addEventListener("submit", function (e) {
    e.preventDefault();
    var value = els.noteInput.value.trim();
    if (!value) return;
    addNote(value);
    els.noteInput.value = "";
    toast("Note saved");
  });

  els.completeNext.addEventListener("click", function () {
    var open = openTasks();
    if (!open.length) {
      els.taskInput.focus();
      els.taskInput.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    completeTask(open[0]);
    toast("Done: " + open[0].title);
  });

  els.briefButton.addEventListener("click", function () {
    runCommand("brief me");
  });

  /* ---------- Suggestions ---------- */
  document.querySelectorAll(".suggestion").forEach(function (button) {
    button.addEventListener("click", function () {
      var command = button.getAttribute("data-command");
      if (command.slice(-1) === " ") {
        els.commandInput.value = command;
        els.commandInput.focus();
        return;
      }
      runCommand(command);
    });
  });

  /* ---------- Command form ---------- */
  els.commandForm.addEventListener("submit", function (e) {
    e.preventDefault();
    var value = els.commandInput.value.trim();
    if (!value) return;
    els.commandInput.value = "";
    runCommand(value);
  });

  document.addEventListener("keydown", function (e) {
    if (e.key === "/" && document.activeElement !== els.commandInput && !isTypingTarget(e.target)) {
      e.preventDefault();
      els.commandInput.focus();
    }
    if (e.key === "Escape" && els.helpDialog.open) {
      els.helpDialog.close();
    }
  });

  function isTypingTarget(target) {
    if (!target) return false;
    var tag = target.tagName;
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
  }

  /* ---------- Help dialog ---------- */
  els.helpOpen.addEventListener("click", openHelp);
  els.helpClose.addEventListener("click", function () { els.helpDialog.close(); });
  els.helpDialog.addEventListener("click", function (e) {
    if (e.target === els.helpDialog) els.helpDialog.close();
  });
  function openHelp() {
    if (typeof els.helpDialog.showModal === "function" && !els.helpDialog.open) {
      els.helpDialog.showModal();
    }
  }

  /* ---------- Voice input ---------- */
  var SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  var nativeBridge = (window.JarvisAndroid && typeof window.JarvisAndroid.startListening === "function") ? window.JarvisAndroid : null;

  if (nativeBridge) {
    // The Android wrapper supplies recognition and speech through its own engine.
    recognition = null;
    window.jarvisVoice = {
      onStart: function () {
        listening = true;
        setListeningUI(true);
        els.voiceState.textContent = "Listening…";
      },
      onPartial: function (text) {
        if (text) els.commandInput.value = text;
      },
      onFinal: function (text) {
        els.commandInput.value = text || "";
        els.voiceState.textContent = "Heard you";
        window.setTimeout(function () {
          var spoken = els.commandInput.value.trim();
          els.commandInput.value = "";
          els.voiceState.textContent = "Standing by";
          if (spoken) runCommand(spoken);
        }, 180);
      },
      onError: function (message) {
        listening = false;
        setListeningUI(false);
        els.voiceState.textContent = "Standing by";
        toast(message || "Voice input hit a snag. Typing always works.");
      },
      onEnd: function () {
        listening = false;
        setListeningUI(false);
        if (els.voiceState.textContent === "Listening…") els.voiceState.textContent = "Standing by";
      }
    };
    window.jarvisSpeech = {
      onEnd: function () { els.coreShell.classList.remove("is-speaking"); }
    };
  } else if (SpeechRecognition) {
    recognition = new SpeechRecognition();
    recognition.lang = "en-GB";
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = function () {
      listening = true;
      setListeningUI(true);
      els.voiceState.textContent = "Listening…";
    };
    recognition.onresult = function (event) {
      var interim = "";
      var final = "";
      for (var i = event.resultIndex; i < event.results.length; i++) {
        var transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) final += transcript;
        else interim += transcript;
      }
      if (interim) els.commandInput.value = interim;
      if (final) {
        els.commandInput.value = final;
        els.voiceState.textContent = "Heard you";
        window.setTimeout(function () {
          var spoken = els.commandInput.value.trim();
          els.commandInput.value = "";
          els.voiceState.textContent = "Standing by";
          if (spoken) runCommand(spoken);
        }, 180);
      }
    };
    recognition.onerror = function (event) {
      listening = false;
      setListeningUI(false);
      els.voiceState.textContent = "Standing by";
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        toast("Microphone access is blocked. Allow it in your browser settings, or type instead.");
      } else if (event.error === "no-speech") {
        toast("I didn’t catch that. Try again, or type it.");
      } else if (event.error !== "aborted") {
        toast("Voice input hit a snag. Typing always works.");
      }
    };
    recognition.onend = function () {
      listening = false;
      setListeningUI(false);
      if (els.voiceState.textContent === "Listening…") els.voiceState.textContent = "Standing by";
    };
  } else {
    els.orbLabel.textContent = "Type to chat";
    els.voiceState.textContent = "Voice unsupported";
    els.inlineMic.setAttribute("aria-label", "Voice input unavailable — type your command");
  }

  function setListeningUI(on) {
    els.coreShell.classList.toggle("is-listening", on);
    els.orb.setAttribute("aria-pressed", on ? "true" : "false");
    els.orb.setAttribute("aria-label", on ? "Stop listening" : "Tap to speak to JARVIS");
    els.inlineMic.classList.toggle("is-listening", on);
    els.inlineMic.setAttribute("aria-pressed", on ? "true" : "false");
  }

  function cancelSpeech() {
    if (nativeBridge) {
      try { nativeBridge.stopSpeaking(); } catch (err) { /* ignore */ }
    } else if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
  }

  function toggleListening() {
    if (nativeBridge) {
      if (listening) {
        nativeBridge.stopListening();
        return;
      }
      cancelSpeech();
      try {
        nativeBridge.startListening();
      } catch (err) {
        toast("Voice input is busy. Give it a moment, or type instead.");
      }
      return;
    }
    if (!recognition) {
      toast("Voice input isn’t supported in this browser. Typing works just as well.");
      els.commandInput.focus();
      return;
    }
    if (listening) {
      recognition.stop();
      return;
    }
    cancelSpeech();
    try {
      recognition.start();
    } catch (err) {
      toast("Voice input is busy. Give it a moment, or type instead.");
    }
  }

  els.orb.addEventListener("click", toggleListening);
  els.inlineMic.addEventListener("click", toggleListening);

  /* ---------- Speech output ---------- */
  var voiceToggleState = state.voice;
  applyVoiceButton();

  els.voiceToggle.addEventListener("click", function () {
    state.voice = !state.voice;
    saveState();
    applyVoiceButton();
    if (state.voice) {
      toast("Spoken replies on");
      speak("Spoken replies on.");
    } else {
      cancelSpeech();
      els.coreShell.classList.remove("is-speaking");
      toast("Spoken replies off");
    }
  });

  function applyVoiceButton() {
    els.voiceToggle.setAttribute("aria-pressed", state.voice ? "true" : "false");
    els.voiceToggle.setAttribute("aria-label", state.voice ? "Spoken replies are on" : "Spoken replies are off");
  }

  function speak(text) {
    if (!state.voice) return;
    if (nativeBridge) {
      try {
        els.coreShell.classList.add("is-speaking");
        nativeBridge.speak(text.replace(/[“”]/g, ""));
      } catch (err) {
        els.coreShell.classList.remove("is-speaking");
      }
      return;
    }
    if (!window.speechSynthesis) return;
    try {
      window.speechSynthesis.cancel();
      var utterance = new SpeechSynthesisUtterance(text.replace(/[“”]/g, ""));
      utterance.lang = "en-GB";
      utterance.rate = 1.02;
      utterance.pitch = 0.92;
      var preferred = null;
      var voices = window.speechSynthesis.getVoices() || [];
      for (var i = 0; i < voices.length; i++) {
        if (/en-GB/i.test(voices[i].lang) && /daniel|arthur|male/i.test(voices[i].name)) { preferred = voices[i]; break; }
      }
      if (!preferred) {
        for (var j = 0; j < voices.length; j++) {
          if (/en-GB/i.test(voices[j].lang)) { preferred = voices[j]; break; }
        }
      }
      if (preferred) utterance.voice = preferred;
      els.coreShell.classList.add("is-speaking");
      utterance.onend = function () { els.coreShell.classList.remove("is-speaking"); };
      utterance.onerror = function () { els.coreShell.classList.remove("is-speaking"); };
      window.speechSynthesis.speak(utterance);
    } catch (err) {
      els.coreShell.classList.remove("is-speaking");
    }
  }

  /* ---------- Focus timer ---------- */
  function clockFormat(seconds) {
    seconds = Math.max(0, Math.round(seconds));
    var m = Math.floor(seconds / 60);
    var s = seconds % 60;
    return (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s;
  }

  function resetFocus(minutes) {
    stopTimer();
    focus.total = minutes * 60;
    focus.remaining = focus.total;
    focus.running = false;
    focus.complete = false;
    focus.endAt = 0;
    updateFocusUI();
  }

  function startFocus() {
    if (focus.remaining <= 0 || focus.complete) {
      focus.remaining = focus.total;
      focus.complete = false;
    }
    focus.running = true;
    focus.endAt = Date.now() + focus.remaining * 1000;
    if (focus.timer) window.clearInterval(focus.timer);
    focus.timer = window.setInterval(tickFocus, 250);
    updateFocusUI();
    renderBrief();
  }

  function pauseFocus() {
    if (!focus.running) return;
    focus.remaining = Math.max(0, (focus.endAt - Date.now()) / 1000);
    focus.running = false;
    stopTimer();
    updateFocusUI();
  }

  function stopFocus() {
    stopTimer();
    focus.running = false;
    focus.complete = false;
    focus.remaining = focus.total;
    focus.endAt = 0;
    updateFocusUI();
    renderBrief();
  }

  function stopTimer() {
    if (focus.timer) {
      window.clearInterval(focus.timer);
      focus.timer = 0;
    }
  }

  function tickFocus() {
    focus.remaining = Math.max(0, (focus.endAt - Date.now()) / 1000);
    if (focus.remaining <= 0) {
      stopTimer();
      focus.running = false;
      focus.complete = true;
      focus.remaining = 0;
      updateFocusUI();
      chime();
      var msg = "Focus session complete. Look away from the screen for a moment, then decide what’s next.";
      appendMessage("assistant", msg, [
        { label: "Start another", command: "start focus " + state.focusMinutes },
        { label: "Brief me", command: "brief me" }
      ]);
      speak(msg);
      toast("Focus complete");
      renderBrief();
      return;
    }
    updateFocusUI();
  }

  function updateFocusUI() {
    var fraction = focus.total ? focus.remaining / focus.total : 0;
    els.focusProgress.style.strokeDasharray = String(C);
    els.focusProgress.style.strokeDashoffset = String(C * (1 - fraction));
    els.focusTime.textContent = clockFormat(focus.remaining);
    els.focusDial.classList.toggle("is-running", focus.running);
    els.focusDial.classList.toggle("is-complete", focus.complete);
    els.focusToggle.classList.toggle("is-running", focus.running);
    if (focus.complete) {
      els.focusState.textContent = "Session complete";
      els.focusToggleLabel.textContent = "Start again";
    } else if (focus.running) {
      els.focusState.textContent = "In progress";
      els.focusToggleLabel.textContent = "Pause";
    } else if (focus.remaining < focus.total) {
      els.focusState.textContent = "Paused";
      els.focusToggleLabel.textContent = "Resume";
    } else {
      els.focusState.textContent = "Ready when you are";
      els.focusToggleLabel.textContent = "Begin focus";
    }
    els.durations.forEach(function (btn) {
      btn.classList.toggle("is-active", parseInt(btn.getAttribute("data-minutes"), 10) === Math.round(focus.total / 60));
      btn.setAttribute("aria-pressed", btn.classList.contains("is-active") ? "true" : "false");
    });
    els.focusToggle.setAttribute("aria-label", els.focusToggleLabel.textContent + " focus timer");
  }

  els.focusToggle.addEventListener("click", function () {
    if (focus.running) {
      pauseFocus();
      toast("Focus paused");
    } else {
      startFocus();
      toast("Focus started · " + Math.round(focus.total / 60) + " minutes");
    }
  });

  els.focusReset.addEventListener("click", function () {
    resetFocus(Math.round(focus.total / 60));
    toast("Timer reset");
  });

  els.durations.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var mins = parseInt(btn.getAttribute("data-minutes"), 10);
      state.focusMinutes = mins;
      saveState();
      resetFocus(mins);
      toast(mins + " minute focus ready");
    });
  });

  function chime() {
    try {
      var AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      var ctx = new AudioCtx();
      var now = ctx.currentTime;
      [523.25, 659.25, 783.99].forEach(function (freq, i) {
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0, now + i * 0.18);
        gain.gain.linearRampToValueAtTime(0.12, now + i * 0.18 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.18 + 1.1);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.18);
        osc.stop(now + i * 0.18 + 1.2);
      });
      window.setTimeout(function () { if (ctx.close) ctx.close(); }, 2200);
    } catch (err) {
      /* audio is optional */
    }
  }

  /* ---------- Toast ---------- */
  function toast(message) {
    els.toast.textContent = message;
    els.toast.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      els.toast.classList.remove("is-visible");
    }, 2800);
  }

  /* ---------- Device sync ---------- */
  var sync = {
    code: state.syncCode || "",
    timer: 0,
    pushTimer: 0,
    busy: false,
    again: false,
    lastSync: 0
  };
  var syncEls = {
    chip: document.getElementById("ready-chip"),
    label: document.getElementById("ready-label"),
    open: document.getElementById("sync-open"),
    dialog: document.getElementById("sync-dialog"),
    close: document.getElementById("sync-close"),
    code: document.getElementById("sync-code"),
    copy: document.getElementById("sync-copy"),
    create: document.getElementById("sync-create"),
    join: document.getElementById("sync-join"),
    input: document.getElementById("sync-input"),
    status: document.getElementById("sync-status"),
    disconnect: document.getElementById("sync-disconnect")
  };

  function formatCode(raw) {
    var clean = String(raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
    return clean.length > 4 ? clean.slice(0, 4) + "-" + clean.slice(4) : clean;
  }

  function makeCode() {
    var alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    var out = "";
    var bytes = new Uint8Array(8);
    if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(bytes);
    else for (var b = 0; b < 8; b++) bytes[b] = Math.floor(Math.random() * 256);
    for (var i = 0; i < 8; i++) out += alphabet.charAt(bytes[i] % alphabet.length);
    return out.slice(0, 4) + "-" + out.slice(4);
  }

  function setSyncChip(kind, text) {
    syncEls.label.textContent = text;
    syncEls.chip.classList.toggle("is-synced", kind === "synced" || kind === "syncing");
    syncEls.chip.classList.toggle("is-offline", kind === "offline" || kind === "error");
  }

  function setSyncStatus(text, kind) {
    syncEls.status.textContent = text;
    syncEls.status.classList.toggle("is-error", kind === "error");
    syncEls.status.classList.toggle("is-ok", kind === "ok");
  }

  function renderSyncPanel() {
    if (sync.code) {
      syncEls.code.textContent = sync.code;
      syncEls.code.classList.remove("is-placeholder");
      syncEls.copy.hidden = false;
      syncEls.create.hidden = true;
      syncEls.disconnect.hidden = false;
      if (!sync.lastSync) setSyncStatus("Linked with code " + sync.code + ". Exchanging changes…");
    } else {
      syncEls.code.textContent = "Not created";
      syncEls.code.classList.add("is-placeholder");
      syncEls.copy.hidden = true;
      syncEls.create.hidden = false;
      syncEls.disconnect.hidden = true;
      setSyncStatus("Not linked. Everything stays on this device.");
    }
  }

  function mergeLists(server, local) {
    var map = {};
    (server || []).forEach(function (item) { if (item && item.id) map[item.id] = item; });
    (local || []).forEach(function (item) {
      if (!item || !item.id) return;
      var prev = map[item.id];
      if (!prev || (item.updatedAt || 0) > (prev.updatedAt || 0)) map[item.id] = item;
    });
    return Object.keys(map).map(function (key) { return map[key]; });
  }

  function applyServerDoc(doc) {
    var nextTasks = mergeLists(doc.tasks, state.tasks);
    var nextNotes = mergeLists(doc.notes, state.notes);
    var changed = JSON.stringify(nextTasks) !== JSON.stringify(state.tasks) || JSON.stringify(nextNotes) !== JSON.stringify(state.notes);
    state.tasks = nextTasks;
    state.notes = nextNotes;
    if (changed) {
      saveState();
      renderTasks();
      renderNotes();
      renderBrief();
    }
    return changed;
  }

  function syncNow() {
    if (!sync.code) return Promise.resolve(false);
    if (!navigator.onLine) {
      setSyncChip("offline", "Offline · saved locally");
      return Promise.resolve(false);
    }
    if (sync.busy) {
      sync.again = true;
      return Promise.resolve(false);
    }
    sync.busy = true;
    setSyncChip("syncing", "Syncing…");
    var code = sync.code;
    return fetch("/api/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: code, tasks: state.tasks, notes: state.notes })
    })
      .then(function (response) {
        return response.json().then(function (data) {
          if (!response.ok) throw new Error(data && data.error ? data.error : "Sync failed");
          return data;
        });
      })
      .then(function (data) {
        if (code !== sync.code) return false;
        var changed = applyServerDoc(data);
        sync.lastSync = Date.now();
        var stamp = new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
        setSyncChip("synced", "Synced · " + stamp);
        if (syncEls.dialog.open) {
          setSyncStatus("Connected. This device and any device using code " + sync.code + " now share the same agenda and notes. Last exchange " + stamp + ".", "ok");
        }
        return changed;
      })
      .catch(function () {
        if (code !== sync.code) return false;
        setSyncChip("offline", "Offline · saved locally");
        if (syncEls.dialog.open) setSyncStatus("Couldn’t reach the vault. Changes are safe on this device and will sync when the connection returns.", "error");
        return false;
      })
      .then(function (changed) {
        sync.busy = false;
        if (sync.again) {
          sync.again = false;
          syncNow();
        }
        return changed;
      });
  }

  function syncTouched() {
    if (!sync.code) return;
    window.clearTimeout(sync.pushTimer);
    sync.pushTimer = window.setTimeout(function () { syncNow(); }, 400);
  }

  function startSyncLoop() {
    if (sync.timer) return;
    sync.timer = window.setInterval(function () {
      if (document.visibilityState === "visible" && sync.code) syncNow();
    }, 12000);
  }

  function syncInit() {
    renderSyncPanel();
    if (sync.code) {
      syncNow();
      startSyncLoop();
    } else {
      setSyncChip("local", "Local · ready");
    }
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible" && sync.code) syncNow();
    });
    window.addEventListener("online", function () {
      if (sync.code) syncNow();
    });
    window.addEventListener("offline", function () {
      if (sync.code) setSyncChip("offline", "Offline · saved locally");
    });
    window.addEventListener("storage", function (event) {
      if (event.key !== STORAGE_KEY) return;
      var fresh = loadState();
      fresh.tasks.concat(fresh.notes).forEach(function (item) {
        if (!item.updatedAt) item.updatedAt = item.createdAt || Date.now();
      });
      state.tasks = fresh.tasks;
      state.notes = fresh.notes;
      if (fresh.syncCode && fresh.syncCode !== sync.code) {
        sync.code = fresh.syncCode;
        renderSyncPanel();
      }
      renderTasks();
      renderNotes();
    });
  }

  syncEls.open.addEventListener("click", function () {
    renderSyncPanel();
    if (typeof syncEls.dialog.showModal === "function" && !syncEls.dialog.open) syncEls.dialog.showModal();
  });
  syncEls.close.addEventListener("click", function () { syncEls.dialog.close(); });
  syncEls.dialog.addEventListener("click", function (event) {
    if (event.target === syncEls.dialog) syncEls.dialog.close();
  });

  syncEls.create.addEventListener("click", function () {
    sync.code = makeCode();
    state.syncCode = sync.code;
    saveState();
    sync.lastSync = 0;
    renderSyncPanel();
    startSyncLoop();
    setSyncStatus("Code created. Enter " + sync.code + " on your other device to connect.", "ok");
    syncNow();
  });

  syncEls.copy.addEventListener("click", function () {
    if (!sync.code) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(sync.code).then(function () {
        toast("Pairing code copied");
      }).catch(function () {
        toast("Copy unavailable — select the code manually");
      });
    } else {
      toast("Copy unavailable — select the code manually");
    }
  });

  syncEls.join.addEventListener("submit", function (event) {
    event.preventDefault();
    var code = formatCode(syncEls.input.value);
    if (!/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code)) {
      setSyncStatus("A pairing code looks like ABCD-2345 — eight letters and numbers.", "error");
      syncEls.input.focus();
      return;
    }
    sync.code = code;
    state.syncCode = code;
    sync.lastSync = 0;
    saveState();
    syncEls.input.value = "";
    renderSyncPanel();
    startSyncLoop();
    setSyncStatus("Connecting to " + code + "…");
    syncNow().then(function () {
      if (sync.lastSync) toast("Devices connected");
    });
  });

  syncEls.disconnect.addEventListener("click", function () {
    sync.code = "";
    state.syncCode = "";
    saveState();
    sync.lastSync = 0;
    setSyncChip("local", "Local · ready");
    renderSyncPanel();
    toast("Stopped syncing on this device");
  });

  /* ---------- Boot ---------- */
  function boot() {
    updateClock();
    window.setInterval(updateClock, 15000);
    renderTasks();
    renderNotes();
    renderTranscript();
    resetFocus(state.focusMinutes);
    saveState();

    var dp = dayPart();
    els.salutation.textContent = dp.greeting + ".";
    els.watch.textContent = dp.watch;
    if (window.speechSynthesis) window.speechSynthesis.getVoices();
    syncInit();
  }

  boot();
})();
