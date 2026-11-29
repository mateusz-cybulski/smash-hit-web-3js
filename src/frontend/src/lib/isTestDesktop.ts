/** URL parameter that starts the desktop game alone, without sockets: the mouse aims and throws. */
export const TEST_DESKTOP_SEARCH_PARAM = 'test-desktop';

/** Local development only (`?test-desktop`); a production build ignores the parameter. */
const isTestDesktop = (): boolean =>
  import.meta.env.DEV && new URLSearchParams(window.location.search).has(TEST_DESKTOP_SEARCH_PARAM);

export default isTestDesktop;
