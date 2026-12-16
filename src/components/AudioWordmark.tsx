/** Use the original transparent Checkmark headset as a silhouette in both themes. */
export function HeadsetMark({ className = '' }: { className?: string }) {
  return <i className={'headset-mark ' + className} aria-hidden="true" />
}

/** One-line setting of the angular CMA_Logo_1 / CMA_Logo_2 lettering.
 * The open K and low A bar stay distinct at compact navigation sizes. */
export default function AudioWordmark() {
  return <svg viewBox="0 0 362 27" role="img" aria-label="Checkmark Audio" className="audio-wordmark"
    fill="none" stroke="currentColor" strokeWidth="3.15" strokeLinejoin="miter" strokeMiterlimit="2">
    <path d="M20.9 5.7a11 11 0 1 0 0 15.6"/>
    <path d="M27 1.5v24m18-24v24M27 13.5h18M72 3H53v21h19M53 13.5h13"/>
    <path d="M96.9 5.7a11 11 0 1 0 0 15.6"/>
    <path d="M104 1.5v23l19-22M114 13l10 11.5M131 25.5v-23l11 22 11-22v23"/>
    <path d="M159 25l10-23 10 23M162 19h14"/>
    <path d="M186 25.5V3h12.5a5.25 5.25 0 0 1 0 10.5H186m9 0 10 11"/>
    <path d="M212 1.5v23l19-22M222 13l10 11.5"/>
    <path d="M248 25l10-23 10 23M251 19h14M275 1.5v14a9.5 9.5 0 0 0 19 0v-14"/>
    <path d="M302 3h8.5a10.5 10.5 0 0 1 0 21H302ZM329 1.5v24"/>
    <circle cx="348" cy="13.5" r="11"/>
  </svg>
}
