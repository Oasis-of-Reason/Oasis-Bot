export const metadata = { title: "About" };

export default function AboutPage() {
  return <main id="main" className="about-section">
      <div className="about-intro"><h1>About this site</h1><p>Log in with Discord to view the event calendar and your cookie balance. Access requires a configured role in the Discord server.</p></div>
      <div className="about-tools"><div><h2>Dashboard</h2><p>See the events you’ve signed up for and open our VRChat group.</p></div><div><h2>Calendar</h2><p>View published Discord and VRChat events, times, and signup links.</p></div><div><h2>My cookies</h2><p>View the same cookie balance used by the Discord bot.</p></div></div>
    </main>;
}
