import { BarChart3, ClipboardList, Truck } from "lucide-react";
import { BrandMark } from "@/components/layout/BrandMark";

const POINTS = [
  { icon: Truck, title: "Sales to delivery", text: "Quotation, order, invoice, payment and handover on one trail." },
  { icon: ClipboardList, title: "Stock and service", text: "Machines, spares and job cards always agree with each other." },
  { icon: BarChart3, title: "Demand forecast and reorder", text: "Forecasts turn into purchase orders you can review before sending." },
];

function WheatEar({ x, y, scale = 1, rotate = 0 }: { x: number; y: number; scale?: number; rotate?: number }) {
  const pairs = [0, 1, 2, 3, 4, 5];
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" fill="none">
      <path d="M0 0 C -2 70 2 130 0 190" />
      {pairs.map((i) => (
        <g key={i}>
          <path d={`M0 ${-6 + i * 15} C -14 ${-18 + i * 15} -16 ${-34 + i * 15} -9 ${-46 + i * 15} C -3 ${-36 + i * 15} -1 ${-20 + i * 15} 0 ${-6 + i * 15}`} />
          <path d={`M0 ${-6 + i * 15} C 14 ${-18 + i * 15} 16 ${-34 + i * 15} 9 ${-46 + i * 15} C 3 ${-36 + i * 15} 1 ${-20 + i * 15} 0 ${-6 + i * 15}`} />
        </g>
      ))}
      <path d="M0 -52 L0 -78" />
    </g>
  );
}

function Wheel({ cx, cy, r, lugs }: { cx: number; cy: number; r: number; lugs: number }) {
  return (
    <g stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx={cx} cy={cy} r={r} fill="#0d1a14" />
      <circle cx={cx} cy={cy} r={r * 0.62} fill="none" strokeOpacity="0.7" />
      <circle cx={cx} cy={cy} r={r * 0.16} fill="none" />
      {Array.from({ length: lugs }).map((_, i) => (
        <line key={i} x1={cx} y1={cy - r - 1} x2={cx} y2={cy - r - r * 0.12} transform={`rotate(${(360 / lugs) * i} ${cx} ${cy})`} />
      ))}
      {[0, 60, 120, 180, 240, 300].map((a) => (
        <line key={a} x1={cx} y1={cy - r * 0.18} x2={cx} y2={cy - r * 0.6} strokeOpacity="0.5" transform={`rotate(${a} ${cx} ${cy})`} />
      ))}
    </g>
  );
}

export function BrandPanel({ dealerName }: { dealerName: string }) {
  return (
    <section className="grain relative isolate hidden overflow-hidden bg-gradient-to-br from-ink-900 via-ink-800 to-brand-900 text-white lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16">
      {/* furrow lines receding to a horizon */}
      <svg aria-hidden className="absolute inset-0 -z-10 h-full w-full" viewBox="0 0 800 1000" preserveAspectRatio="xMidYMax slice" fill="none">
        <defs>
          <linearGradient id="furrow-fade" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity="0" />
            <stop offset="0.35" stopColor="#fff" stopOpacity="0.14" />
            <stop offset="1" stopColor="#fff" stopOpacity="0.07" />
          </linearGradient>
          <radialGradient id="glow" cx="0.78" cy="0.12" r="0.7">
            <stop offset="0" stopColor="#3fb283" stopOpacity="0.35" />
            <stop offset="1" stopColor="#3fb283" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="800" height="1000" fill="url(#glow)" />
        {Array.from({ length: 23 }).map((_, i) => {
          const k = i - 11;
          return <path key={i} d={`M${400 + k * 10} 560 C ${400 + k * 40} 700 ${400 + k * 110} 850 ${400 + k * 230} 1000`} stroke="url(#furrow-fade)" strokeWidth="1.4" />;
        })}
        {[600, 640, 700, 780, 880].map((y, i) => (
          <path key={y} d={`M0 ${y} Q 400 ${y - 36 - i * 6} 800 ${y}`} stroke="#fff" strokeOpacity={0.05 + i * 0.01} strokeWidth="1" />
        ))}
      </svg>

      <div className="flex items-center gap-3">
        <BrandMark className="size-10" />
        <div>
          <p className="text-[15px] font-semibold leading-tight tracking-tight">{dealerName}</p>
          <p className="text-label text-white/55">Dealership ERP</p>
        </div>
      </div>

      <div className="max-w-lg">
        <h2 className="text-[40px] font-semibold leading-[1.08] tracking-[-0.03em] text-balance xl:text-[46px]">Run the whole dealership from one screen</h2>
        <p className="mt-4 max-w-md text-[15px] leading-relaxed text-white/65">
          Tractors, spares, customers, service and accounts share one set of records, so nobody has to re-type a number.
        </p>
        <ul className="mt-9 space-y-5">
          {POINTS.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex gap-4">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/[0.08] text-brand-300 ring-1 ring-white/10">
                <Icon size={19} strokeWidth={1.75} />
              </span>
              <div>
                <p className="text-[15px] font-medium">{title}</p>
                <p className="mt-0.5 text-body text-white/55">{text}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <div className="relative -mb-4 mt-8 h-52 xl:h-60">
        <svg aria-hidden viewBox="0 0 560 260" className="absolute bottom-0 left-0 h-full w-auto text-brand-300/80" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M0 248 H560" strokeOpacity="0.35" />
          <path d="M20 256 H120 M170 256 H330 M380 256 H540" strokeOpacity="0.2" />
          {/* body and hood */}
          <path d="M214 150 V128 Q214 118 224 118 H350 Q362 118 367 129 L384 168 V192 H214 Z" fill="#0d1a14" />
          <path d="M240 118 V106 M262 118 V106" strokeOpacity="0.7" />
          <path d="M338 118 V70 Q338 64 344 64 H350" />
          <path d="M300 136 H372" strokeOpacity="0.5" />
          <path d="M312 150 H368 M312 158 H368 M312 166 H368" strokeOpacity="0.35" />
          {/* cab */}
          <path d="M128 168 L138 84 Q139 76 147 76 H206 Q214 76 214 84 V168" fill="#0d1a14" />
          <path d="M150 92 H202 V138 H146 Z" strokeOpacity="0.75" />
          <path d="M120 76 H222" />
          <path d="M174 92 V138" strokeOpacity="0.4" />
          {/* axle details */}
          <path d="M150 218 L214 192 M384 192 L402 248" strokeOpacity="0.4" />
          <Wheel cx={160} cy={198} r={58} lugs={22} />
          <Wheel cx={398} cy={226} r={32} lugs={14} />
        </svg>
        <svg aria-hidden viewBox="0 0 160 260" className="absolute bottom-0 right-2 h-[95%] w-auto text-brand-200/55" fill="none">
          <WheatEar x={40} y={86} scale={0.82} rotate={-6} />
          <WheatEar x={86} y={64} scale={1} rotate={2} />
          <WheatEar x={130} y={92} scale={0.78} rotate={9} />
        </svg>
      </div>
    </section>
  );
}
