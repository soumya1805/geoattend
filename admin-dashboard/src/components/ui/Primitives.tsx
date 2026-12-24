import React from 'react';
import { LucideIcon } from 'lucide-react';

export const Card: React.FC<{
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
}> = ({ children, className = '', onClick }) => (
  <div
    onClick={onClick}
    className={`rounded-[20px] bg-[var(--card)] border border-[var(--border)] shadow-[0_2px_12px_rgba(43,38,35,0.04)] transition duration-150 ${
      onClick ? 'cursor-pointer hover:border-[#E8684A]/50' : ''
    } ${className}`}
  >
    {children}
  </div>
);

export const Button: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: 'primary' | 'secondary' | 'ghost';
    size?: 'sm' | 'md';
  }
> = ({ variant = 'primary', size = 'md', className = '', children, ...props }) => {
  const base =
    'inline-flex items-center justify-center gap-1.5 font-semibold rounded-xl transition duration-150 min-h-[40px] disabled:opacity-50';
  const sz = size === 'sm' ? 'px-3 py-1.5 text-xs min-h-[34px]' : 'px-4 py-2 text-xs';
  const variants = {
    primary: 'bg-[#E8684A] hover:bg-[#D9593D] text-white shadow-sm',
    secondary:
      'bg-[var(--card)] hover:bg-[var(--bg)] text-[var(--text)] border border-[var(--border)]',
    ghost: 'bg-transparent hover:bg-[var(--bg)] text-[var(--muted)] hover:text-[var(--text)]',
  };
  return (
    <button className={`${base} ${sz} ${variants[variant]} ${className}`} {...props}>
      {children}
    </button>
  );
};

export type StatusTone = 'green' | 'amber' | 'red' | 'blue' | 'purple';

export const Badge: React.FC<{
  tone?: StatusTone;
  children: React.ReactNode;
  className?: string;
}> = ({ tone = 'blue', children, className = '' }) => {
  const toneStyles: Record<StatusTone, React.CSSProperties> = {
    green: { backgroundColor: 'var(--status-green-bg)', color: 'var(--status-green-text)' },
    amber: { backgroundColor: 'var(--status-amber-bg)', color: 'var(--status-amber-text)' },
    red: { backgroundColor: 'var(--status-red-bg)', color: 'var(--status-red-text)' },
    blue: { backgroundColor: 'var(--status-blue-bg)', color: 'var(--status-blue-text)' },
    purple: { backgroundColor: 'var(--status-purple-bg)', color: 'var(--status-purple-text)' },
  };
  return (
    <span
      style={toneStyles[tone]}
      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${className}`}
    >
      {children}
    </span>
  );
};

const AVATAR_PALETTE = ['#E8684A', '#1F7A45', '#1F5FA8', '#8A5A00', '#5B3FA6'];

export const Avatar: React.FC<{
  name?: string | null;
  size?: 'sm' | 'md' | 'lg';
  index?: number;
}> = ({ name, size = 'md', index = 0 }) => {
  const initials = (name || 'U')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
  const sz =
    size === 'sm' ? 'w-7 h-7 text-[10px]' : size === 'lg' ? 'w-11 h-11 text-sm' : 'w-9 h-9 text-xs';
  return (
    <div
      style={{ backgroundColor: AVATAR_PALETTE[index % AVATAR_PALETTE.length] }}
      className={`${sz} rounded-full flex items-center justify-center font-bold text-white shrink-0 border-2 border-[var(--card)]`}
    >
      {initials || 'U'}
    </div>
  );
};

export const AvatarStack: React.FC<{ names: Array<string | undefined | null>; extra?: number }> = ({
  names,
  extra = 0,
}) => (
  <div className="flex items-center">
    {names.slice(0, 4).map((n, idx) => (
      <div key={idx} className="-ml-2 first:ml-0">
        <Avatar name={n} size="sm" index={idx} />
      </div>
    ))}
    {extra > 0 && (
      <span className="ml-1.5 text-[11px] font-bold text-[var(--muted)]">+{extra}</span>
    )}
  </div>
);

export const IconTile: React.FC<{
  icon: LucideIcon;
  tone?: StatusTone | 'coral';
}> = ({ icon: Icon, tone = 'coral' }) => {
  const styles: Record<string, React.CSSProperties> = {
    coral: { backgroundColor: 'var(--active-bg)', color: 'var(--active-text)' },
    green: { backgroundColor: 'var(--status-green-bg)', color: 'var(--status-green-text)' },
    amber: { backgroundColor: 'var(--status-amber-bg)', color: 'var(--status-amber-text)' },
    red: { backgroundColor: 'var(--status-red-bg)', color: 'var(--status-red-text)' },
    blue: { backgroundColor: 'var(--status-blue-bg)', color: 'var(--status-blue-text)' },
    purple: { backgroundColor: 'var(--status-purple-bg)', color: 'var(--status-purple-text)' },
  };
  return (
    <div
      style={styles[tone]}
      className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
    >
      <Icon className="w-5 h-5" />
    </div>
  );
};

export const EmptyState: React.FC<{
  icon: LucideIcon;
  title: string;
  description: string;
}> = ({ icon: Icon, title, description }) => (
  <div className="py-12 px-6 text-center flex flex-col items-center justify-center">
    <IconTile icon={Icon} tone="coral" />
    <p className="text-sm font-bold text-[var(--text)] mt-3">{title}</p>
    <p className="text-xs text-[var(--muted)] mt-1 max-w-sm">{description}</p>
  </div>
);
