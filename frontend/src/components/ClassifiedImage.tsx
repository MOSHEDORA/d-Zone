import { useEffect, useState } from 'react';
import { ImageOff } from 'lucide-react';
import { isClassifiedImgRef, resolveClassifiedImage } from '../lib/classifiedsClient';

interface ClassifiedImageProps {
  src?: string | null;
  alt: string;
  className?: string;
}

export function ClassifiedImage({ src, alt, className = '' }: ClassifiedImageProps) {
  const [resolved, setResolved] = useState<string | null>(() =>
    src && !isClassifiedImgRef(src) ? src : null
  );
  const [errored, setErrored] = useState(false);

  useEffect(() => {
    setErrored(false);
    if (!src) {
      setResolved(null);
      return;
    }
    if (!isClassifiedImgRef(src)) {
      setResolved(src);
      return;
    }
    let active = true;
    resolveClassifiedImage(src).then((data) => {
      if (active) setResolved(data);
    });
    return () => {
      active = false;
    };
  }, [src]);

  if (!resolved || errored) {
    return (
      <div className={`bg-[#F1ECE3] text-[#8B8379] flex items-center justify-center ${className}`}>
        <ImageOff className="w-6 h-6 opacity-60" />
      </div>
    );
  }

  return (
    <img
      src={resolved}
      alt={alt}
      loading="lazy"
      onError={() => setErrored(true)}
      className={className}
    />
  );
}
