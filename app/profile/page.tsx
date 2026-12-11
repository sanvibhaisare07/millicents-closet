import Avatar from "@/components/studio/Avatar";

export default function ProfilePage() {
  return (
    <div className="fashion-page">
      <h1>Profile</h1>
      <section className="fashion-panel">
        <h2>Avatar appearance</h2>
        <p>Appearance customisation is planned for a future update.</p>
        <div className="avatar-preview"><Avatar /></div>
      </section>
      <section className="fashion-panel">
        <h2>Style preferences</h2>
        <p>You’ll be able to record favourite colours, styles, and occasions here.</p>
      </section>
    </div>
  );
}
