import type { ImgHTMLAttributes } from 'react';

/** Application logo (public/logo.webp). */
export default function AppLogoIcon({
    className,
    alt = '',
    ...props
}: ImgHTMLAttributes<HTMLImageElement>) {
    return (
        <img
            {...props}
            src="/logo.webp"
            alt={alt}
            className={`object-contain ${className ?? ''}`}
        />
    );
}
