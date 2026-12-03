export const metadata = { title: "Privacy Policy · AI Influencer Challenge" };

export default function Privacy() {
  return (
    <div className="container stack" style={{ maxWidth: 720 }}>
      <div className="card card-pad stack" style={{ gap: 12 }}>
        <h1>Privacy Policy</h1>
        <p>
          AI Influencer Challenge is a private website for two participants. When you connect TikTok, Instagram
          or YouTube, it stores your account name, profile picture, follower count and the statistics of posts
          you publish during the challenge (views, likes, comments), plus the login token needed to update them.
        </p>
        <p>
          Login tokens are stored encrypted. The data is only shown to the two participants behind the site
          password, is not sold or shared with anyone, and is not used for advertising.
        </p>
        <p>
          Disconnecting an account on the setup page deletes its stored login token. You can also revoke
          access at any time in the TikTok, Instagram or Google account settings.
        </p>
      </div>
    </div>
  );
}
