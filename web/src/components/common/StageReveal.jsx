import { useState, useEffect } from 'react';

export function StageReveal({
  children,
  isExiting = false,
  className = '',
  exitScale = 'scale-[1.03]',
  ...attributes
}) {
  const [entered, setEntered] = useState(false);

  useEffect(() => {
    let frame1 = 0;
    let frame2 = 0;
    frame1 = requestAnimationFrame(() => {
      frame2 = requestAnimationFrame(() => {
        setEntered(true);
      });
    });
    return () => {
      cancelAnimationFrame(frame1);
      cancelAnimationFrame(frame2);
    };
  }, []);

  const motionClass = isExiting
    ? `opacity-0 ${exitScale} blur-[6px] duration-300 pointer-events-none`
    : entered
      ? 'opacity-100 duration-500'
      : 'opacity-0 scale-[0.975] blur-[6px] duration-500';

  return (
    <div {...attributes}
      className={`transition-all ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${motionClass} ${className}`}
    >
      {children}
    </div>
  );
}