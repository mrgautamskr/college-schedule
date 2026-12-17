
import Logo from "../Logo";

export default function PageShell({ title, back, children }) {
  return <>
    <header className="mobile-page-header"><button type="button" onClick={back} className="back-button">‹</button><div><span className="header-eyebrow"><Logo size={14} label="" /> COLLEGE ORGANIZER</span><h1>{title}</h1></div></header>
    {children}
  </>;
}
