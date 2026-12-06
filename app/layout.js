import './globals.css';

export const metadata = {
  title: 'Footnote — Outreach with receipts',
  description: 'Fact-grounded cold outreach workspace for candidates targeting Indian startups.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
