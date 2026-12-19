/** Screen-printed skate motif for account pages. No WebGL context on forms. */
export function SkatePrint() {
  const brown = "#5F1D00", chalk = "#FCF8F5", orange = "#E66B35";
  const rows = [[115,218],[151,205],[188,191],[222,170],[248,142],[260,111],[266,79]];
  return <svg viewBox="0 0 520 430" fill="none" aria-hidden="true" strokeLinejoin="round" strokeLinecap="round">
    <g transform="rotate(-12 260 230)" stroke={brown} strokeWidth="5">
      <g stroke={chalk}><path d="M22 161h108M83 141h77M427 247h60M440 226h69M15 318h40" />
        <path d="M173 65v38m-19-19h38M461 126v28m-14-14h28" strokeWidth="3" /></g>
      <path fill={brown} d="M114 266h286v53H128z"/>
      <path fill="#D5BAA7" d="M83 270h306v50H176l-28 19H80l14-38z"/>
      <path fill={brown} d="M90 309l-30 7-12 27h55l-2-18z"/>
      <path stroke={chalk} d="M208 305h89"/>
      {[169,354].map(x=><g key={x} transform={"translate("+x+" 345)"}>
        <circle r="48" fill={brown} cx="14" cy="-2"/>
        <circle r="48" fill={chalk} /><circle r="36" stroke="#EDDCD0" strokeWidth="3"/>
        <circle r="26" fill={brown} stroke={orange}/><circle r="13" fill={chalk} />
        <circle r="6" fill={brown} stroke="none"/>
        {Array.from({length:8},(_,i)=><circle key={i} r="2.5" cy="19" fill={orange} stroke="none" transform={"rotate("+i*45+")"}/>)}
      </g>)}
      <path d="M389 80 Q401 10 420 29 Q435 43 392 93" strokeWidth="11"/>
      <path fill={brown} d="M57 256Q51 295 101 297H403L410 254Z"/>
      <path stroke={orange} strokeDasharray="6 6" strokeWidth="3" d="M64 272Q75 285 103 285H400"/>
      <path fill={chalk} d="M60 260Q54 227 106 210Q236 180 249 136L259 53Q324 65 394 52Q381 128 404 212L406 270H98Q68 270 60 260Z"/>
      <path fill={brown} d="M258 55Q320 68 394 52L392 86Q319 99 255 88Z"/>
      <path stroke={orange} strokeWidth="3" strokeDasharray="5 6" d="M266 78Q316 89 386 78"/>
      <path fill={brown} d="M151 268Q201 206 303 187T391 120Q405 215 404 260Q382 193 284 228Z"/>
      <path stroke={orange} strokeWidth="2.7" strokeDasharray="5 5" d="M174 255Q226 206 310 195Q379 183 387 156"/>
      <path d="M119 268Q120 230 176 218Q293 182 293 63" strokeWidth="4"/>
      {rows.map(([x,y])=><g key={x}><circle cx={x} cy={y} r="8" fill={brown} strokeWidth="2"/>
        <path d={"M"+x+" "+y+"q-12 -10 -33 -10"} stroke={orange} strokeWidth="10"/></g>)}
      <path d="M246 76Q200 29 194 62Q192 85 246 76Q275 34 290 55Q305 76 246 76L211 120" stroke={orange} strokeWidth="10"/>
    </g>
  </svg>;
}
