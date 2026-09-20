import React, { useState, useEffect, useLayoutEffect, useRef, useCallback, ReactNode, HTMLAttributes } from 'react';

export interface ElasticNavProps extends HTMLAttributes<HTMLElement> {
  /** 
   * Minimum container width (in pixels) below which the navigation morphs into a hamburger drawer.
   * @default 640
   */
  minWidth?: number;

  /** 
   * Alias for minWidth representing physical stress/compression threshold in pixels.
   */
  stressThreshold?: number;

  /** 
   * Custom brand/logo component or text to fix on the left.
   */
  brand?: ReactNode;

  /**
   * Accessible label for the navigation landmark.
   * @default "Main Navigation"
   */
  ariaLabel?: string;

  /**
   * Children components representing logo, navigation links, and action buttons.
   */
  children?: ReactNode;

  /**
   * Additional custom CSS classes
   */
  className?: string;
}

export const ElasticNav: React.FC<ElasticNavProps> = ({
  minWidth = 640,
  stressThreshold,
  brand,
  ariaLabel = 'Main Navigation',
  children,
  className = '',
  style,
  ...restProps
}) => {
  const containerRef = useRef<HTMLElement>(null);
  const [containerWidth, setContainerWidth] = useState<number>(1200);
  const [isCollapsed, setIsCollapsed] = useState<boolean>(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState<boolean>(false);

  const threshold = stressThreshold ?? minWidth;

  // 1. Container-Aware Resize Observer & Dimensional Tracking
  const updateDimensions = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;

    const rect = el.getBoundingClientRect();
    const width = rect.width || el.clientWidth || window.innerWidth;
    
    setContainerWidth(width);
    const shouldCollapse = width < threshold;
    
    setIsCollapsed(shouldCollapse);
    if (!shouldCollapse) {
      setIsDrawerOpen(false);
    }
  }, [threshold]);

  useLayoutEffect(() => {
    updateDimensions();
  }, [updateDimensions]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver(() => {
      updateDimensions();
    });

    observer.observe(el);

    if (el.parentElement) {
      observer.observe(el.parentElement);
    }

    window.addEventListener('resize', updateDimensions);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', updateDimensions);
    };
  }, [updateDimensions]);

  // 2. Keyboard & Accessibility (ESC key close handler)
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isDrawerOpen) {
        setIsDrawerOpen(false);
      }
    },
    [isDrawerOpen]
  );

  useEffect(() => {
    if (isDrawerOpen) {
      window.addEventListener('keydown', handleKeyDown);
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
    };
  }, [isDrawerOpen, handleKeyDown]);

  const toggleDrawer = () => {
    setIsDrawerOpen((prev) => !prev);
  };

  const closeDrawer = () => {
    setIsDrawerOpen(false);
  };

  // 3. Smart Children Parsing & Unwrapping
  let innerChildren = React.Children.toArray(children);

  // If developer wraps an existing container (<nav>, <header>, <div>) as sole child, unwrap its inner children
  if (innerChildren.length === 1 && React.isValidElement(innerChildren[0])) {
    const singleChild = innerChildren[0] as React.ReactElement<any>;
    if (singleChild.props && singleChild.props.children) {
      innerChildren = React.Children.toArray(singleChild.props.children);
    }
  }

  const logoElement = brand || (innerChildren.length > 0 ? innerChildren[0] : null);
  const menuElements = brand ? innerChildren : innerChildren.slice(1);


  return (
    <nav
      ref={containerRef}
      role="navigation"
      aria-label={ariaLabel}
      className={`elastic-nav ${isCollapsed ? 'elastic-nav--collapsed' : ''} ${className}`.trim()}
      style={{
        ...style,
        ['--elastic-container-w' as any]: `${containerWidth}px`,
      }}
      {...restProps}
    >
      <div className="elastic-nav__header">
        {/* Brand / Logo Area (Always visible in navbar header) */}
        {logoElement && <div className="elastic-nav__brand">{logoElement}</div>}

        {/* Desktop View (Visible when container width >= threshold) */}
        {!isCollapsed && (
          <div className="elastic-nav__menu-desktop">
            {menuElements}
          </div>
        )}

        {/* Mobile View Toggle Button (Visible when container width < threshold) */}
        {isCollapsed && (
          <button
            type="button"
            className={`elastic-nav__toggle ${isDrawerOpen ? 'elastic-nav__toggle--active' : ''}`}
            onClick={toggleDrawer}
            aria-expanded={isDrawerOpen}
            aria-controls="elastic-nav-drawer"
            aria-label={isDrawerOpen ? 'Close Navigation Menu' : 'Open Navigation Menu'}
          >
            <span className="elastic-nav__toggle-icon" aria-hidden="true">
              <span className="elastic-nav__toggle-line elastic-nav__toggle-line--top" />
              <span className="elastic-nav__toggle-line elastic-nav__toggle-line--middle" />
              <span className="elastic-nav__toggle-line elastic-nav__toggle-line--bottom" />
            </span>
          </button>
        )}
      </div>

      {/* Mobile Drawer Overlay */}
      {isCollapsed && (
        <>
          <div
            className={`elastic-nav__backdrop ${isDrawerOpen ? 'elastic-nav__backdrop--open' : ''}`}
            onClick={closeDrawer}
            aria-hidden="true"
          />

          <div
            id="elastic-nav-drawer"
            className={`elastic-nav__drawer ${isDrawerOpen ? 'elastic-nav__drawer--open' : ''}`}
            aria-hidden={!isDrawerOpen}
            role="dialog"
            aria-modal="true"
            aria-label="Mobile Navigation Menu"
          >
            <div className="elastic-nav__drawer-content">
              {menuElements}
            </div>
          </div>
        </>
      )}
    </nav>
  );
};

export default ElasticNav;
