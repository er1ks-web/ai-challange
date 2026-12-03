export const metadata = { title: "Terms of Service · AI Influencer Challenge" };

export default function Terms() {
  return (
    <div className="container stack" style={{ maxWidth: 720 }}>
      <div className="card card-pad stack" style={{ gap: 12 }}>
        <h1>Terms of Service</h1>
        <p>
          AI Influencer Challenge is a private, password-protected website used by two people to compare the
          results of their own social media accounts during a 30-day challenge. It is not a commercial service.
        </p>
        <p>
          You may only connect accounts that you own or manage. The site reads public statistics of your own
          posts (views, likes, comments and followers) to show a scoreboard. It never posts, comments or sends
          messages on your behalf.
        </p>
        <p>
          You can disconnect an account at any time on the setup page, or revoke access in the TikTok,
          Instagram or Google settings. The site is provided as is, without any warranty.
        </p>
      </div>
    </div>
  );
}
