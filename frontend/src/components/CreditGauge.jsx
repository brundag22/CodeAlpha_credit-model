import { useEffect, useRef, useState } from "react";

/**
 * Semi-circular credit score gauge (300–850).
 * Needle sweeps from -120° (300) to +120° (850).
 */
export default function CreditGauge({ score, size = 320 }) {
  const [deg, setDeg] = useState(-120);
  const needleRef = useRef(null);

  useEffect(() => {
    // Map score 300..850 -> -120..+120 degrees
    const target = -120 + ((score - 300) / 550) * 240;
    setDeg(target);
    if (needleRef.current) {
      needleRef.current.style.setProperty("--to-deg", `${target}deg`);
    }
  }, [score]);

  const tierColor = score >= 720 ? "#22c55e" : score >= 650 ? "#f59e0b" : "#ef4444";

  const cx = size / 2;
  const cy = size * 0.62;
  const r = size * 0.42;
  const startAngle = -120; // degrees
  const endAngle = 120;
  // arc endpoints
  const toRad = (deg) => (deg * Math.PI) / 180;
  const startPoint = {
    x: cx + r * Math.cos(toRad(startAngle)),
    y: cy + r * Math.sin(toRad(startAngle)),
  };
  const endPoint = {
    x: cx + r * Math.cos(toRad(endAngle)),
    y: cy + r * Math.sin(toRad(endAngle)),
  };

  const tierLabel = score >= 720 ? "Low Risk" : score >= 650 ? "Moderate Risk" : "High Risk";

  return (
    <div className="w-full flex flex-col items-center justify-center">
      <svg
        width={size}
        height={size * 0.72}
        viewBox={`0 0 ${size} ${size * 0.72}`}
        className="text-slate-700"
      >
        {/* Track arc */}
        <path
          d={`M ${startPoint.x} ${startPoint.y} A ${r} ${r} 0 0 1 ${endPoint.x} ${endPoint.y}`}
          stroke="rgba(255,255,255,0.08)"
          strokeWidth={14}
          fill="none"
          strokeLinecap="round"
        />
        {/* Colored progress arc based on score tier */}
        <path
          d={`M ${startPoint.x} ${startPoint.y} A ${r} ${r} 0 0 1 ${cx + r * Math.cos(toRad(deg))} ${cy + r * Math.sin(toRad(deg))}`}
          stroke={tierColor}
          strokeWidth={14}
          fill="none"
          strokeLinecap="round"
          className="transition-all duration-1000 ease-out"
        />
        {/* Tick marks & labels */}
        {[300, 450, 600, 720, 850].map((tick) => {
          const t = -120 + ((tick - 300) / 550) * 240;
          const tx = cx + (r + 10) * Math.cos(toRad(t));
          const ty = cy + (r + 10) * Math.sin(toRad(t));
          const lx = cx + (r + 30) * Math.cos(toRad(t));
          const ly = cy + (r + 30) * Math.sin(toRad(t));
          return (
            <g key={tick}>
              <line
                x1={cx + r * Math.cos(toRad(t))}
                y1={cy + r * Math.sin(toRad(t))}
                x2={tx}
                y2={ty}
                stroke="rgba(255,255,255,0.25)"
                strokeWidth={2}
              />
              <text
                x={lx}
                y={ly + 5}
                fontSize="10"
                fill="rgba(255,255,255,0.55)"
                textAnchor="middle"
                dominantBaseline="middle"
              >
                {tick}
              </text>
            </g>
          );
        })}
        {/* Center dot */}
        <circle cx={cx} cy={cy} r={7} fill={tierColor} />
        {/* Needle */}
        <line
          ref={needleRef}
          x1={cx}
          y1={cy}
          x2={cx + (r - 18) * Math.cos(toRad(-120))}
          y2={cy + (r - 18) * Math.sin(toRad(-120))}
          stroke={tierColor}
          strokeWidth={4}
          strokeLinecap="round"
          className="transition-transform duration-1200 ease-out"
          style={{ transformOrigin: `${cx}px ${cy}px`, transform: `rotate(${deg}deg)` }}
        />
      </svg>
      <div className="mt-6 text-center">
        <div className="text-3xl font-bold tracking-tight text-white">{score}</div>
        <div className="text-xs font-semibold tracking-wider uppercase text-slate-400 mt-1">
          Credit Score (300–850)
        </div>
        <div className={`mt-2 text-sm font-bold ${tierColor}`}>{tierLabel}</div>
      </div>
    </div>
  );
}
