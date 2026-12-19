(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const modeSelect = $("gameMode");

  let mode = "doubles";
  let state;
  let history = [];
  let recognition = null;
  let voiceOn = false;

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
  }

  function undo() {
    if (!history.length) return;

    const last = history.pop();
    state = last.previous;
    render();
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

  function processCommand(text) {
    const t = text.toLowerCase().trim();

    if (/team a won|a队赢|a队得分|a队胜/.test(t)) {
      awardPoint("A");
    } else if (/team b won|b队赢|b队得分|b队胜/.test(t)) {
      awardPoint("B");
    } else if (/undo|撤销|退回/.test(t)) {
      undo();
    } else if (/new game|重新开始|新比赛/.test(t)) {
      newGame();
    } else {
      $("status").textContent = "COMMAND NOT RECOGNIZED";
    }
  }


  function stopVoice() {
    voiceOn = false;
    if (recognition) recognition.stop();
    recognition = null;
    $("voice").textContent = "🎙 Mic Off";
    $("speakScore").textContent = "🔊 Score";
  }

  function startVoice() {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      $("status").textContent = "Speech recognition unavailable";
      return;
    }

    recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.lang = "en-US";

    recognition.onresult = event => {
      const text =
        event.results[event.results.length - 1][0].transcript;
      processCommand(text);
    };

    recognition.onerror = event => {
      $("status").textContent = "Voice error: " + event.error;
    };

    recognition.onend = () => {
      if (voiceOn && recognition) {
        try { recognition.start(); } catch (e) {}
      }
    };

    voiceOn = true;
    $("voice").textContent = "🔊 Voice On";
    try {
      recognition.start();
      $("status").textContent = "LISTENING";
    } catch (e) {
      stopVoice();
      $("status").textContent = "Cannot start voice recognition";
    }
  }

$("voice").addEventListener("click", () => {
  if (voiceOn) {
    stopVoice();
  } else {
    startVoice();
  }
});

$("speakScore").addEventListener("click", () => {
  announceScore();
});


  mode = modeSelect.value || "doubles";
  modeSelect.value = mode;
  state = initialState();
  render();
})();
