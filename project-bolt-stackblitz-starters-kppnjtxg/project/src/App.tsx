import { useEffect, useRef, useState } from "react";
import BuriedComplexGame from "./components/BuriedComplexGame";
import { FULL_ITEM_CATALOG, computePlayerMaxStats } from "./lib/deep-signal-engine";
import { loadSurveyorProfile, type SurveyorProfile } from "./lib/deep-signal-store";
import { drawAbandonedLabIntroScene, getSkinTheme } from "./lib/Pixel-skins";
import { game, GAME_VERSION } from "./config";

function OutpostHeroBackdrop({ profile, isCard = false }: { profile: SurveyorProfile; isCard?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let raf = 0;
    const render = (now: number) => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (canvas && ctx) {
        ctx.imageSmoothingEnabled = false;
        const skin = getSkinTheme(profile.activeSkin);
        const loopProg = 0.25 + (Math.sin(now * 0.00045) * 0.5 + 0.5) * 0.45;
        drawAbandonedLabIntroScene(ctx, canvas.width, canvas.height, loopProg, skin, now);

        // Drifting subterranean signal dust particles
        for (let i = 0; i < 16; i++) {
          const px = ((i * 53 + now * 0.018) % canvas.width);
          const py = canvas.height - 25 - ((i * 29 + now * 0.025) % 145);
          ctx.fillStyle = i % 3 === 0 ? "rgba(255, 43, 214, 0.55)" : "rgba(111, 227, 193, 0.55)";
          ctx.fillRect(Math.round(px), Math.round(py), 2, 2);
        }
      }
      raf = window.requestAnimationFrame(render);
    };
    raf = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(raf);
  }, [profile.activeSkin]);

  return (
    <canvas
      ref={canvasRef}
      width={720}
      height={340}
      style={
        isCard
          ? {
              width: "100%",
              height: "auto",
              borderRadius: 12,
              border: "2px solid #28473c",
              imageRendering: "pixelated",
              boxShadow: "0 18px 44px rgba(0, 0, 0, 0.65)",
            }
          : {
              position: "fixed",
              inset: 0,
              width: "100%",
              height: "100%",
              objectFit: "cover",
              opacity: 0.28,
              pointerEvents: "none",
              imageRendering: "pixelated",
              zIndex: 0,
            }
      }
    />
  );
}

function SignalAppLogoTile() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;

    ctx.fillStyle = "#08120f";
    ctx.fillRect(0, 0, 96, 96);

    ctx.strokeStyle = "#6fe3c1";
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 88, 88);

    ctx.fillStyle = "#142922";
    ctx.beginPath();
    ctx.arc(48, 64, 28, Math.PI, 0);
    ctx.lineTo(76, 84);
    ctx.lineTo(20, 84);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "#6fe3c1";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(48, 46, 12, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(48, 46, 20, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();

    ctx.fillStyle = "#0a0d0f";
    ctx.fillRect(38, 50, 20, 16);
    ctx.fillStyle = "#f4f8f7";
    ctx.fillRect(40, 52, 16, 12);
    ctx.fillStyle = "#0a0d0f";
    ctx.fillRect(44, 55, 2, 6);
    ctx.fillRect(50, 55, 2, 6);

    ctx.fillStyle = "#ffcf56";
    ctx.fillRect(46, 68, 4, 14);
    ctx.fillRect(42, 70, 12, 3);
  }, []);

  return (
    <canvas
      ref={canvasRef}
      width={96}
      height={96}
      style={{
        width: 96,
        height: 96,
        borderRadius: 18,
        imageRendering: "pixelated",
        boxShadow: "0 10px 26px rgba(111, 227, 193, 0.25)",
      }}
    />
  );
}

export default function App() {
  const [inGame, setInGame] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.location.pathname.startsWith("/play/deep-signal") : false,
  );
  const [profile, setProfile] = useState<SurveyorProfile>(() => loadSurveyorProfile());
  const [playReady, setPlayReady] = useState<boolean>(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setPlayReady(true), 2100);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const playing = window.location.pathname.startsWith("/play/deep-signal");
      setInGame(playing);
      if (!playing) setProfile(loadSurveyorProfile());
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const launchGame = () => {
    window.history.pushState({}, "", "/play/deep-signal");
    setInGame(true);
  };

  const exitToWebsite = () => {
    window.history.pushState({}, "", "/");
    setProfile(loadSurveyorProfile());
    setInGame(false);
  };

  if (inGame) {
    return <BuriedComplexGame onBackToArcade={exitToWebsite} />;
  }
  const stats = computePlayerMaxStats(
    profile.level,
    profile.stats,
    profile.equippedGear,
    profile.slotUpgradeLevels,
    profile.activeSkin,
  );

  return (
    <div
      style={{
        position: "relative",
        minHeight: "100vh",
        backgroundColor: "#060b09",
        color: "#e6f5ee",
        fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        padding: "20px 18px 64px",
        boxSizing: "border-box",
        overflowX: "hidden",
      }}
    >
      {/* Full-Screen Live Animated BTC Outpost & Pine Forest Backdrop */}
      <OutpostHeroBackdrop profile={profile} />

      <header
        style={{
          position: "relative",
          zIndex: 1,
          width: "100%",
          maxWidth: 1020,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "12px 18px",
          background: "rgba(12, 22, 19, 0.9)",
          border: "2px solid #223b32",
          borderRadius: 12,
          marginBottom: 26,
          backdropFilter: "blur(6px)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span
            style={{
              display: "inline-block",
              width: 12,
              height: 12,
              borderRadius: 3,
              background: "#6fe3c1",
              boxShadow: "0 0 12px #6fe3c1",
            }}
          />
          <span style={{ fontWeight: 900, fontSize: 15, letterSpacing: 2, color: "#f2fff9" }}>
            {game("title.site", "JB PLAYNET")}
          </span>
          <span
            style={{
              fontSize: 10,
              padding: "2px 7px",
              borderRadius: 5,
              background: "#163027",
              color: "#6fe3c1",
              fontWeight: 800,
            }}
          >
            v{GAME_VERSION}
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 12 }}>
          <span style={{ color: "#ffcf4d", fontWeight: 700 }}>{profile.gold} GOLD</span>
          <span style={{ color: "#5ec8ff", fontWeight: 700 }}>{profile.diamonds} DIAMONDS</span>
        </div>
      </header>

      {/* Main Opening Stage: Animated BTC Outpost + Sector 10 Lore Hook + Delayed Fade-In PLAY Button */}
      <section
        style={{
          position: "relative",
          zIndex: 1,
          width: "100%",
          maxWidth: 1020,
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
          gap: 26,
          alignItems: "center",
          padding: "28px 24px",
          background: "rgba(11, 20, 17, 0.92)",
          border: "2px solid #26453a",
          borderRadius: 16,
          marginBottom: 28,
          backdropFilter: "blur(6px)",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 13 }}>
          <div style={{ fontSize: 11, letterSpacing: 2.2, color: "#6fe3c1", fontWeight: 900 }}>
            {game("title.name", "THE SIGNAL BELOW")} · VERSION {GAME_VERSION}
          </div>
          <div style={{ fontSize: 10, letterSpacing: 1.5, color: "#ffcf56", fontWeight: 800 }}>
            {game("credits.line", "CODE & GAME DESIGN BY BRAYDEN · ART & WORLD DESIGN BY MAX")}
          </div>

          <h1
            style={{
              margin: 0,
              fontSize: "clamp(24px, 3.4vw, 34px)",
              fontWeight: 900,
              lineHeight: 1.15,
              color: "#f2fff9",
            }}
          >
            {game("lobby.heading", "Something is still transmitting.")}
          </h1>

          <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.65, color: "#b3d6c8" }}>
            “{game("lobby.lore_before", "YEARS AFTER THE BRIGHT TOMORROWS COMPANY SEALED ITS SUBTERRANEAN FACILITY, AN UNKNOWN CARRIER WAVE BEGAN TRANSMITTING FROM")}{" "}
            <strong style={{ color: "#ffcf56" }}>{game("lobby.lore_highlight", "SECTOR 10 AND BELOW")}</strong>{game("lobby.lore_after", ". STEP THROUGH THE FOREST COURTYARD, BREACH THE BULKHEADS, AND DISCOVER WHAT IS STILL BROADCASTING.")}”
          </p>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, fontSize: 11 }}>
            <span
              style={{
                padding: "5px 10px",
                borderRadius: 6,
                background: "#12241e",
                border: "1px solid #28473c",
                color: "#8de8cb",
              }}
            >
              SURVEYOR LV.{profile.level}
            </span>
            <span
              style={{
                padding: "5px 10px",
                borderRadius: 6,
                background: "#12241e",
                border: "1px solid #28473c",
                color: "#8de8cb",
              }}
            >
              ATK {stats.totalAttack} · HP {stats.maxHealth}
            </span>
            <span
              style={{
                padding: "5px 10px",
                borderRadius: 6,
                background: "#12241e",
                border: "1px solid #28473c",
                color: "#8de8cb",
              }}
            >
              DEEPEST F{String(profile.deepestFloor).padStart(2, "0")}
            </span>
            <span
              style={{
                padding: "5px 10px",
                borderRadius: 6,
                background: "#1c1726",
                border: "1px solid #443366",
                color: "#d4a8ff",
                fontWeight: 700,
              }}
            >
              INDEX {profile.discoveredItems.length}/{FULL_ITEM_CATALOG.length}
            </span>
          </div>

          {/* Smooth Delayed Fade-In PLAY Button */}
          <div
            style={{
              marginTop: 6,
              opacity: playReady ? 1 : 0,
              transform: playReady ? "translateY(0)" : "translateY(8px)",
              transition: "opacity 900ms ease, transform 900ms ease",
              pointerEvents: playReady ? "auto" : "none",
            }}
          >
            <button
              type="button"
              onClick={launchGame}
              style={{
                padding: "14px 32px",
                borderRadius: 12,
                border: "2px solid #9effdf",
                background: "#6fe3c1",
                color: "#06120e",
                fontWeight: 900,
                fontSize: 15,
                letterSpacing: 1.8,
                cursor: "pointer",
                boxShadow: "0 10px 28px rgba(111, 227, 193, 0.32)",
              }}
            >
              {game("lobby.play_button", "▶ PLAY THE SIGNAL BELOW")}
            </button>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
          <OutpostHeroBackdrop profile={profile} isCard />
          <span style={{ fontSize: 11, color: "#7ca394" }}>
            BTC Surface Outpost · Carrier Frequency 142.8 MHz Locked
          </span>
        </div>
      </section>

      {/* Clean Single App Tile Docked Below */}
      <section
        id="featured-apps"
        style={{
          position: "relative",
          zIndex: 1,
          width: "100%",
          maxWidth: 1020,
          display: "flex",
          flexDirection: "column",
          gap: 12,
        }}
      >
        <div
          onClick={launchGame}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              launchGame();
            }
          }}
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: 20,
            padding: 18,
            background: "rgba(14, 29, 24, 0.92)",
            border: "2px solid #2e5447",
            borderRadius: 16,
            cursor: "pointer",
            boxShadow: "0 14px 34px rgba(0, 0, 0, 0.45)",
          }}
        >
          <SignalAppLogoTile />

          <div style={{ flex: 1, minWidth: 240, display: "flex", flexDirection: "column", gap: 5 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <span style={{ fontSize: 18, fontWeight: 900, color: "#f2fff9", letterSpacing: 1.5 }}>
                {game("title.name", "THE SIGNAL BELOW")}
              </span>
              <span
                style={{
                  fontSize: 10,
                  padding: "2px 8px",
                  borderRadius: 999,
                  background: "rgba(111, 227, 193, 0.16)",
                  border: "1px solid #6fe3c1",
                  color: "#6fe3c1",
                  fontWeight: 800,
                }}
              >
                {game("title.flagship", "FLAGSHIP ARPG")} · v{GAME_VERSION}
              </span>
            </div>

            <p style={{ margin: 0, fontSize: 12, color: "#9bc4b4", lineHeight: 1.55 }}>
              Subterranean extraction ARPG featuring the Sector 0 Forest Courtyard Trial, 2x Charge Cleaves,
              10 milestone Surveyor suits, Max&apos;s custom 16-bit Husks &amp; Guardians across 12 sectors,
              duplicate fusion (3 → 9 → 27), and the 5-Chapter Surveyor Field Book.
            </p>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              launchGame();
            }}
            style={{
              padding: "13px 24px",
              borderRadius: 12,
              border: "2px solid #9effdf",
              background: "#6fe3c1",
              color: "#06120e",
              fontWeight: 900,
              fontSize: 13,
              letterSpacing: 1.2,
              cursor: "pointer",
            }}
          >
            {game("lobby.launch_button", "LAUNCH ▶")}
          </button>
        </div>
      </section>
    </div>
  );
}
