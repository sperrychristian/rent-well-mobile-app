import { render, screen, fireEvent } from '@testing-library/react-native';
import Avatar from './Avatar';

// profile photos: the photo when there's one, the initials when there isn't, and the initials again (plus
// one call to reload) when a photo won't load, which is what an expired signed url does

const url = 'https://files.example.com/a.jpg?sig=one';

test('no photo shows the initials', () => {
  render(<Avatar name="Sam Rivera" />);
  expect(screen.getByText('SR', { includeHiddenElements: true })).toBeTruthy();
  expect(screen.queryByTestId('avatar-photo', { includeHiddenElements: true })).toBeNull();
});

test('a photo url shows the photo instead of the initials', () => {
  render(<Avatar name="Sam Rivera" uri={url} />);
  const photo = screen.getByTestId('avatar-photo', { includeHiddenElements: true });
  expect(photo.props.source).toEqual({ uri: url });
  expect(screen.queryByText('SR', { includeHiddenElements: true })).toBeNull();
});

test('a photo that fails to load falls back to the initials and asks for a reload once', () => {
  const onLoadError = jest.fn();
  const view = render(<Avatar name="Sam Rivera" uri={url} onLoadError={onLoadError} />);
  fireEvent(screen.getByTestId('avatar-photo', { includeHiddenElements: true }), 'error');
  expect(screen.getByText('SR', { includeHiddenElements: true })).toBeTruthy();
  expect(onLoadError).toHaveBeenCalledTimes(1);

  // the same dead url stays on the initials, a fresh url gets a new try
  view.rerender(<Avatar name="Sam Rivera" uri={url} onLoadError={onLoadError} />);
  expect(screen.queryByTestId('avatar-photo', { includeHiddenElements: true })).toBeNull();
  view.rerender(
    <Avatar
      name="Sam Rivera"
      uri="https://files.example.com/a.jpg?sig=two"
      onLoadError={onLoadError}
    />,
  );
  expect(screen.getByTestId('avatar-photo', { includeHiddenElements: true })).toBeTruthy();
});

test('a missing name still draws something', () => {
  render(<Avatar name="" />);
  expect(screen.getByText('?', { includeHiddenElements: true })).toBeTruthy();
});
