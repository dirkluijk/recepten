/** The open book from the app icon, in the accent colour of the theme. */
export function BookMark({ size = 56 }: { size?: number }) {
  return (
    <svg
      className="book-mark"
      viewBox="0 0 100 100"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <g
        transform="translate(50 50) scale(1.2) translate(-50 -51)"
        fill="currentColor"
        fillRule="evenodd"
      >
        <path d="M15 31 Q11 31 11 35 V73 Q11 78 16 77 Q34 72 45 77 Q50 83 55 77 Q66 72 84 77 Q89 78 89 73 V35 Q89 31 85 31 V71 Q64 65 50 76 Q36 65 15 71Z" />
        <path d="M49 73 Q39 63 18 68 Q17 68 17 67 V27 Q17 25 19 24.5 C29 21 43 23 49 31ZM34 57 C30 52 24 49 24 44 C24 38 31 37 34 43 C37 37 44 38 44 44 C44 49 38 52 34 57Z" />
        <path
          transform="translate(100 0) scale(-1 1)"
          d="M49 73 Q39 63 18 68 Q17 68 17 67 V27 Q17 25 19 24.5 C29 21 43 23 49 31ZM44 60 C46 64 41 66 39 62 L33 50 C31 47 27 49 24 42 C20 32 28 29 34 36 C38 41 34 45 37 49Z"
        />
      </g>
    </svg>
  );
}
