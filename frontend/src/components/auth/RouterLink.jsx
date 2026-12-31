import { Typography } from 'antd';
import { useHref, useLinkClickHandler } from 'react-router-dom';

// A themed antd link that navigates inside the app (keeps ctrl/cmd-click for a new tab).
export default function RouterLink({ to, state, replace, children, ...rest }) {
  const href = useHref(to);
  const handleClick = useLinkClickHandler(to, { state, replace });
  return (
    <Typography.Link href={href} onClick={handleClick} {...rest}>
      {children}
    </Typography.Link>
  );
}
