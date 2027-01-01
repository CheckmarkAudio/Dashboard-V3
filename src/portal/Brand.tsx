import logo from './art/logo.png'
export default function Brand() {
  return (
    <span className="cp-brand">
      <img alt="" src={logo} />
      <span>
        Checkmark<small>Audio studio</small>
      </span>
    </span>
  )
}
