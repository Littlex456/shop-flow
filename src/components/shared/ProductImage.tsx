import React, { useState } from 'react';
import { Package } from 'lucide-react';
import { cn } from '@/src/lib/utils';

interface ProductImageProps {
  src?: string;
  alt: string;
  className?: string;
  iconClassName?: string;
}

export const ProductImage: React.FC<ProductImageProps> = ({
  src,
  alt,
  className,
  iconClassName,
}) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={cn(
          'flex items-center justify-center rounded-lg bg-slate-100 text-slate-400 dark:bg-zinc-800 dark:text-zinc-500 shrink-0',
          className
        )}
        aria-label={alt}
      >
        <Package className={cn('h-5 w-5', iconClassName)} />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={cn('rounded-lg object-cover bg-slate-100 dark:bg-zinc-800 shrink-0', className)}
    />
  );
};
