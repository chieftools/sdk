/** A Font Awesome icon from the class names the shell data uses, such as `fad fa-satellite` or `fa-toolbox`. */
export function FontAwesomeIcon({icon, className = ''}: {icon: string | null | undefined; className?: string}) {
    if (!icon) {
        return null;
    }

    // Icons without a style prefix are duotone, as in the Blade shell
    const classes = /(^|\s)fa[bdlrst]?(\s|$)|fa-(solid|regular|light|duotone|brands)/.test(icon) ? icon : `fad ${icon}`;

    return <i aria-hidden="true" className={`${classes} fa-fw ${className}`.trim()} />;
}
