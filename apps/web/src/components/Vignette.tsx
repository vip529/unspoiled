// Original chapter ornament. A skyline cut from three layers of ink.
export function Vignette({ london }: { london: boolean }) {
  return (
    <svg className="vignette" viewBox="0 0 580 104" aria-hidden="true">
      <circle cx="316" cy="51" r="40" fill="#ffad73" />
      <g stroke="currentColor" strokeWidth="1.4" fill="none" strokeLinecap="round">
        <path d="M208 24q7-1 11 5 2-7 10-8m-35 14q5-1 8 3 2-5 7-5m39-19q4 0 7 4 1-5 6-6" />
      </g>
      <path fill="#a6c8c4" d="M15 87Q77 82 123 67T236 75L274 77L378 52L442 66Q494 64 565 87Z" />
      <path fill="#719c9a" d="M48 88Q105 76 177 80Q220 58 250 56L328 73Q417 50 508 88Z" />
      {london && (
        <g fill="#416567">
          <path d="M112 89V75h7v-7h3v7h8V60h7V48h4v12h10v11h7V54h4v-9h4v9h4v14h6V56h13v15h9v-9h15v10h8V44h4V30h3l3-18 3 18h3v14h4v28h6V58h11v12h10v-9h7v23h45v-9h14V60h9v10h5V48h4v22h16V54h5Q376 35 389 33V26h2v-7h2v7h2v7Q408 35 411 54h5v17h5V60h14v-7h4v7h9v12h7V53h6V43h4v10h5v26h12v10Z" />
          <path d="M366 55h52v3h-52zM221 41h20v3h-20z" />
          <circle cx="231" cy="50" r="4.5" fill="#ffda9b" />
          {Array.from({ length: 9 }, (_, i) => (
            <path key={i} d={`M${376 + i * 4} 60v8`} stroke="#f6c390" strokeWidth="1.5" />
          ))}
        </g>
      )}
      <path fill="#26494c" d="M10 89Q80 85 104 78L178 81L217 74L309 83L370 72L476 79L570 89Z" />
      <path d="M98 94h150m30 0h192m-274 5h147m18 0h21" fill="none" stroke="#78a5a0" />
    </svg>
  );
}
