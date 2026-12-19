(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const modeSelect = $("gameMode");

  let mode = "doubles";
  let state;
  let history = [];
  let recognition = null;

  function initialState() {
    return {
      scoreA: 0,
      scoreB: 0,
      servingTeam: "A",
      server: mode === "doubles" ? 2 : 1,
      openingService: mode === "doubles",
      // The initial doubles serving team starts with server 2.
      // Singles uses server 1.
    };
  }

  function snapshot() {
    return JSON.parse(JSON.stringify(state));
  }

  function servingScore() {
    const serving = state.servingTeam === "A"
      ? state.scoreA : state.scoreB;
    const receiving = state.servingTeam === "A"
      ? state.scoreB : state.scoreA;

    return mode === "doubles"
      ? `${serving} – ${receiving} – ${state.server}`
      : `${serving} – ${receiving}`;
  }

  function render() {
    $("scoreA").textContent = state.scoreA;
    $("scoreB").textContent = state.scoreB;
    $("scoreCall").textContent = servingScore();

    $("server").textContent =
      `Serving: Team ${state.servingTeam}` +
      (mode === "doubles" ? ` · Server ${state.server}` : "");

    $("serveA").textContent =
      state.servingTeam === "A" ? "● SERVING" : "";

    $("serveB").textContent =
      state.servingTeam === "B" ? "● SERVING" : "";

    if (!history.length) {
      $("history").textContent = "No points recorded yet.";
    } else {
      $("history").innerHTML = history.map((h, i) => {
        const score = mode === "doubles"
          ? `${h.scoreA}-${h.scoreB}-${h.server}`
          : `${h.scoreA}-${h.scoreB}`;

        return `<div style="padding:8px;border-bottom:1px solid #888">
          ${i + 1}. Team ${h.winner} won · ${score}
        </div>`;
      }).reverse().join("");
    }

    $("status").textContent = "READY TO PLAY";
  }

  function awardPoint(winner) {
    const previous = snapshot();
    const oldMode = mode;

    if (winner === state.servingTeam) {
      // Serving team wins: score a point.
      if (winner === "A") state.scoreA++;
      else state.scoreB++;

      // The same server keeps serving.
    } else {
      // Receiving team wins: no point is awarded.
      if (mode === "singles") {
        state.servingTeam = winner;
        state.server = 1;
      } else if (state.openingService) {
        // First service of the game: immediate side-out.
        state.servingTeam = winner;
        state.server = 1;
        state.openingService = false;
      } else if (state.server === 1) {
        // First server loses: second server takes over.
        state.server = 2;
      } else {
        // Second server loses: side-out.
        state.servingTeam = winner;
        state.server = 1;
      }
    }

    history.push({
      previous,
      mode: oldMode,
      winner,
      scoreA: state.scoreA,
      scoreB: state.scoreB,
      servingTeam: state.servingTeam,
      server: state.server
    });

    render();
    if ($("autoAnnounce").checked) announceScore();
  }

  function undo() {
    if (!history.length) return;

    const last = history.pop();
    state = last.previous;
    render();
    if ($("autoAnnounce").checked) announceScore();
  }

  function newGame() {
    state = initialState();
    history = [];
    render();
  }

  function changeMode() {
    const requested = modeSelect.value;

    if (history.length &&
        !confirm("Changing mode will start a new game. Continue?")) {
      modeSelect.value = mode;
      return;
    }

    mode = requested;
    newGame();
  }

  $("pointA").addEventListener("click", () => awardPoint("A"));
  $("pointB").addEventListener("click", () => awardPoint("B"));
  $("undo").addEventListener("click", undo);

  $("reset").addEventListener("click", () => {
    if (confirm("Start a new game?")) newGame();
  });

  modeSelect.addEventListener("change", changeMode);

  let listeningRequested = false;
  let speaking = false;
  let restartTimer = null;
  let announcementId = 0;

  function voiceStatus(message) {
    $("voiceStatus").textContent = message;
  }

  function updateMic() {
    $("voice").textContent = listeningRequested ? "🎙 Mic On" : "🎙 Mic Off";
    $("voice").setAttribute("aria-pressed", String(listeningRequested));
  }

  function announceScore() {
    if (!("speechSynthesis" in window) || !("SpeechSynthesisUtterance" in window)) {
      voiceStatus("Score speech is unavailable in this browser.");
      return;
    }
    const chinese = $("voiceLanguage").value === "zh-CN";
    const serving = state.servingTeam === "A" ? state.scoreA : state.scoreB;
    const receiving = state.servingTeam === "A" ? state.scoreB : state.scoreA;
    const message = chinese
      ? `当前比分 ${serving} 比 ${receiving}${mode === "doubles" ? `，第 ${state.server} 发球` : ""}`
      : `Score ${serving} to ${receiving}${mode === "doubles" ? `, server ${state.server}` : ""}.`;
    const id = ++announcementId;
    speaking = true;
    clearTimeout(restartTimer);
    if (recognition) {
      const old = recognition;
      recognition = null;
      old.abort();
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(message);
    utterance.lang = $("voiceLanguage").value;
    utterance.rate = 0.9;
    const finished = () => {
      if (id !== announcementId) return;
      speaking = false;
      if (listeningRequested) scheduleRecognition();
      else voiceStatus("");
    };
    utterance.onend = finished;
    utterance.onerror = () => {
      if (id !== announcementId) return;
      finished();
      voiceStatus("Score announcement could not be played.");
    };
    window.speechSynthesis.speak(utterance);
  }

  function processCommand(text) {
    const t = text.toLowerCase().trim().replace(/[\s，。！!,.'’]/g, "");
    if (/^(team)?a(won|wins|scores|scored|point)$|^a队(赢|得分|胜|赢了)$/.test(t)) {
      awardPoint("A");
    } else if (/^(team)?b(won|wins|scores|scored|point)$|^b队(赢|得分|胜|赢了)$/.test(t)) {
      awardPoint("B");
    } else if (/^(undo|撤销|退回)$/.test(t)) {
      undo();
    } else if (/^(score|whatsthescore|whatisthescore|比分|报分)$/.test(t)) {
      announceScore();
      return;
    } else if (/^(newgame|重新开始|新比赛)$/.test(t)) {
      newGame();
    } else {
      voiceStatus("Command not recognized: " + text);
      return;
    }
    voiceStatus("Recognized: " + text);
  }

  function scheduleRecognition() {
    clearTimeout(restartTimer);
    if (listeningRequested && !speaking && !recognition) {
      restartTimer = setTimeout(startRecognition, 400);
    }
  }

  function stopVoice() {
    listeningRequested = false;
    clearTimeout(restartTimer);
    const old = recognition;
    recognition = null;
    if (old) old.abort();
    updateMic();
    voiceStatus("Microphone off.");
  }

  function startRecognition() {
    if (!listeningRequested || speaking || recognition) return;
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      stopVoice();
      voiceStatus("Speech recognition is unavailable in this browser.");
      return;
    }
    const session = new SpeechRecognition();
    recognition = session;
    session.continuous = true;
    session.interimResults = false;
    session.lang = $("voiceLanguage").value;
    session.onstart = () => {
      if (recognition === session) voiceStatus("Listening for commands.");
    };
    session.onresult = event => {
      if (recognition !== session) return;
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) processCommand(event.results[i][0].transcript);
      }
    };
    session.onerror = event => {
      if (recognition !== session) return;
      if (event.error !== "no-speech" && event.error !== "aborted") {
        stopVoice();
        voiceStatus("Microphone error: " + event.error);
      }
    };
    session.onend = () => {
      if (recognition === session) {
        recognition = null;
        scheduleRecognition();
      }
    };
    try {
      session.start();
    } catch (error) {
      stopVoice();
      voiceStatus("Cannot start microphone: " + error.message);
    }
  }

  $("voice").addEventListener("click", () => {
    if (listeningRequested) stopVoice();
    else {
      listeningRequested = true;
      updateMic();
      startRecognition();
    }
  });

  $("voiceLanguage").addEventListener("change", () => {
    if (recognition) {
      const old = recognition;
      recognition = null;
      old.abort();
      scheduleRecognition();
    }
  });
  $("speakScore").addEventListener("click", announceScore);
  updateMic();

  mode = modeSelect.value || "doubles";
  modeSelect.value = mode;
  state = initialState();
  render();
})();
