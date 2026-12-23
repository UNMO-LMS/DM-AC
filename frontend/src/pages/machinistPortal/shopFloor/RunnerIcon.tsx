// Side view runner: har joint alag ghoomta hai (animation machinistShopFloor.css mein)
function Leg({ far = false }: { far?: boolean }) {
  return (
    <g className={`mp-runner__thigh${far ? " mp-runner__far" : ""}`}>
      <path d="M11 13.5V17.8" />
      <g className="mp-runner__shin">
        <path d="M11 17.8V22" />
      </g>
    </g>
  );
}

function Arm({ far = false }: { far?: boolean }) {
  return (
    <g className={`mp-runner__arm${far ? " mp-runner__far" : ""}`}>
      <path d="M13 8.4V12" />
      <path d="M13 12l3-1.2" />
    </g>
  );
}

export function RunnerIcon({ size = 14 }: { size?: number }) {
  return (
    <svg
      className="mp-runner"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="#22C55E"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <g className="mp-runner__body">
        <Arm far />
        <Leg far />
        <circle cx="15.2" cy="3.8" r="2.3" fill="#22C55E" stroke="none" />
        <path d="M13.4 7.8L11 13.5" />
        <Leg />
        <Arm />
      </g>
    </svg>
  );
}
