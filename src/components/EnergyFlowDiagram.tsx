import type { EnergyFlowSummary } from '../shared/energy';

interface EnergyFlowDiagramProps {
  flow: EnergyFlowSummary;
  batterySocPct: number;
}

export function EnergyFlowDiagram({ flow, batterySocPct }: EnergyFlowDiagramProps) {
  const hasFlow = flow.rawMachinesWatts > 20;

  return (
    <section
      aria-label="Real-Time Energy Conversion Flow"
      className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Kinetic-to-Grid Energy Flow
          </h2>
          <p className="text-sm text-slate-600">
            Live conversion stages from mechanical generators through MPPT bus, hybrid inverter, storage, and building load.
          </p>
        </div>

        <div className="text-right">
          <div className="text-xs text-slate-500">End-to-End Conversion Efficiency</div>
          <div className="text-xl font-bold font-mono tabular-nums text-emerald-700">
            {flow.netEfficiencyPct.toFixed(1)}%
          </div>
        </div>
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox="0 0 920 230"
          className="w-full min-w-[680px] h-auto block"
          role="img"
          aria-label={`Energy flow: ${flow.rawMachinesWatts} watts harvested, ${flow.inverterOutWatts} watts inverted, ${flow.batteryChargeWatts} watts to battery, ${flow.buildingGridWatts} watts to building grid`}
        >
          {/* Connection Pipes */}
          <path id="pipe-1" d="M 190 115 L 270 115" stroke="#E2E8F0" strokeWidth="14" strokeLinecap="round" fill="none" />
          <path d="M 190 115 L 270 115" stroke="#10B981" strokeWidth="4" strokeLinecap="round" fill="none" />

          <path id="pipe-2" d="M 435 115 L 515 115" stroke="#E2E8F0" strokeWidth="14" strokeLinecap="round" fill="none" />
          <path d="M 435 115 L 515 115" stroke="#10B981" strokeWidth="4" strokeLinecap="round" fill="none" />

          <path id="pipe-3a" d="M 685 95 C 715 95, 715 58, 745 58" stroke="#E2E8F0" strokeWidth="10" strokeLinecap="round" fill="none" />
          <path d="M 685 95 C 715 95, 715 58, 745 58" stroke="#0284C7" strokeWidth="3.5" strokeLinecap="round" fill="none" />

          <path id="pipe-3b" d="M 685 135 C 715 135, 715 172, 745 172" stroke="#E2E8F0" strokeWidth="10" strokeLinecap="round" fill="none" />
          <path d="M 685 135 C 715 135, 715 172, 745 172" stroke="#10B981" strokeWidth="3.5" strokeLinecap="round" fill="none" />

          {/* Animated energy flow particles */}
          {hasFlow && (
            <>
              <circle r="4.5" fill="#059669">
                <animateMotion dur="1.4s" repeatCount="indefinite" path="M 190 115 L 270 115" />
              </circle>
              <circle r="4.5" fill="#059669">
                <animateMotion dur="1.4s" begin="0.7s" repeatCount="indefinite" path="M 190 115 L 270 115" />
              </circle>
              <circle r="4.5" fill="#059669">
                <animateMotion dur="1.4s" repeatCount="indefinite" path="M 435 115 L 515 115" />
              </circle>
              <circle r="4" fill="#0284C7">
                <animateMotion dur="1.6s" repeatCount="indefinite" path="M 685 95 C 715 95, 715 58, 745 58" />
              </circle>
              <circle r="4" fill="#059669">
                <animateMotion dur="1.6s" begin="0.4s" repeatCount="indefinite" path="M 685 135 C 715 135, 715 172, 745 172" />
              </circle>
            </>
          )}

          {/* Stage 1: Kinetic Generators */}
          <rect x="14" y="55" width="176" height="120" rx="10" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.5" />
          <text x="30" y="82" fill="#475569" fontSize="11" fontWeight="600">01. KINETIC MACHINES</text>
          <text x="30" y="114" fill="#0F172A" fontSize="22" fontWeight="700" fontFamily="JetBrains Mono, monospace">
            {Math.round(flow.rawMachinesWatts)} W
          </text>
          <text x="30" y="138" fill="#64748B" fontSize="11">48V DC Variable Output</text>
          <text x="30" y="156" fill="#059669" fontSize="11" fontWeight="600">Direct Mechanical Harvest</text>

          {/* Stage 2: DC Bus & MPPT */}
          <rect x="270" y="55" width="165" height="120" rx="10" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.5" />
          <text x="286" y="82" fill="#475569" fontSize="11" fontWeight="600">02. DC BUS &amp; MPPT</text>
          <text x="286" y="114" fill="#0F172A" fontSize="22" fontWeight="700" fontFamily="JetBrains Mono, monospace">
            {Math.round(flow.dcBusWatts)} W
          </text>
          <text x="286" y="138" fill="#64748B" fontSize="11">97.5% stage efficiency</text>
          <text x="286" y="156" fill="#D97706" fontSize="11" fontFamily="JetBrains Mono, monospace">
            -{flow.dcBusLossWatts.toFixed(1)} W loss
          </text>

          {/* Stage 3: Hybrid Inverter */}
          <rect x="515" y="55" width="170" height="120" rx="10" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.5" />
          <text x="531" y="82" fill="#475569" fontSize="11" fontWeight="600">03. HYBRID INVERTER</text>
          <text x="531" y="114" fill="#0F172A" fontSize="22" fontWeight="700" fontFamily="JetBrains Mono, monospace">
            {Math.round(flow.inverterOutWatts)} W
          </text>
          <text x="531" y="138" fill="#64748B" fontSize="11">94.2% AC sync · 50 Hz</text>
          <text x="531" y="156" fill="#D97706" fontSize="11" fontFamily="JetBrains Mono, monospace">
            -{flow.inverterLossWatts.toFixed(1)} W loss
          </text>

          {/* Stage 4A: Battery Bank */}
          <rect x="745" y="16" width="162" height="90" rx="10" fill="#F0F9FF" stroke="#BAE6FD" strokeWidth="1.5" />
          <text x="760" y="40" fill="#0369A1" fontSize="11" fontWeight="600">BATTERY BANK ({batterySocPct.toFixed(0)}%)</text>
          <text x="760" y="68" fill="#0F172A" fontSize="19" fontWeight="700" fontFamily="JetBrains Mono, monospace">
            {Math.round(flow.batteryChargeWatts)} W
          </text>
          <text x="760" y="90" fill="#64748B" fontSize="10" fontFamily="JetBrains Mono, monospace">
            96.8% · -{flow.batteryLossWatts.toFixed(1)} W loss
          </text>

          {/* Stage 4B: Building Microgrid */}
          <rect x="745" y="124" width="162" height="90" rx="10" fill="#ECFDF5" stroke="#A7F3D0" strokeWidth="1.5" />
          <text x="760" y="148" fill="#047857" fontSize="11" fontWeight="600">BUILDING MICROGRID</text>
          <text x="760" y="176" fill="#0F172A" fontSize="19" fontWeight="700" fontFamily="JetBrains Mono, monospace">
            {Math.round(flow.buildingGridWatts)} W
          </text>
          <text x="760" y="198" fill="#047857" fontSize="10">
            Active HVAC &amp; lighting offset
          </text>
        </svg>
      </div>
    </section>
  );
}
