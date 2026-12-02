import Link from 'next/link';
import { Icon } from '../demo-icon';

export type MarketingTab = 'seo' | 'tracking' | 'sms' | 'smsgw' | 'ads';

type Tab = [MarketingTab, string, string, 'search' | 'pulse' | 'msg' | 'gear' | 'fb'];

/**
 * Marketing tabs (client's final demo MK_TABS: SEO, Tracking & pixels, SMS marketing, SMS gateway),
 * plus the read-only Facebook campaign history the owner asked to keep.
 */
export function MarketingTabs({ on, smsGateway }: { on: MarketingTab; smsGateway: boolean }) {
  const tabs: Tab[] = [
    ['seo', 'SEO', '/admin/marketing', 'search'],
    ['tracking', 'Tracking & pixels', '/admin/settings/tracking', 'pulse'],
    ['sms', 'SMS marketing', '/admin/marketing/sms', 'msg'],
  ];
  if (smsGateway) tabs.push(['smsgw', 'SMS gateway', '/admin/settings/sms', 'gear']);
  tabs.push(['ads', 'Facebook history', '/admin/marketing/ads', 'fb']);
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
