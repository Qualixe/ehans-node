import Link from 'next/link';
import { Icon } from '../demo-icon';

export type MarketingTab = 'campaigns' | 'seo' | 'tracking' | 'sms';

/** Marketing tabs (client's final demo MK_TABS). */
export function MarketingTabs({ on, smsGateway }: { on: MarketingTab; smsGateway: boolean }) {
  type Tab = [MarketingTab, string, string, 'mega' | 'search' | 'pulse' | 'gear'];
  const tabs: Tab[] = [
    ['campaigns', 'Campaigns & SMS', '/admin/marketing', 'mega'],
    ['seo', 'SEO', '/admin/marketing/seo', 'search'],
    ['tracking', 'Tracking & pixels', '/admin/settings/tracking', 'pulse'],
  ];
  if (smsGateway) tabs.push(['sms', 'SMS gateway', '/admin/settings/sms', 'gear']);
  return (
    <div className="tabs mk-tabs" style={{ width: 'max-content', maxWidth: '100%' }}>
      {tabs.map(([k, l, href, icon]) => (
        <Link key={k} href={href} className={on === k ? 'on' : undefined}>
          <Icon name={icon} />
          {l}
        </Link>
      ))}
    </div>
  );
}
