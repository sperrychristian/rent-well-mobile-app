import { render, screen, fireEvent, act } from '@testing-library/react-native';
import * as Location from 'expo-location';
import PropertyFormModal from './PropertyFormModal';

// assignment 14: the property form's location part. a no explains why and the typed address still saves,
// a yes pins it and fills an empty address, and Find address on map is the fallback

beforeEach(() => {
  jest.clearAllMocks();
  Location.requestForegroundPermissionsAsync.mockResolvedValue({
    granted: true,
    canAskAgain: true,
  });
  Location.hasServicesEnabledAsync.mockResolvedValue(true);
  Location.getCurrentPositionAsync.mockResolvedValue({
    coords: { latitude: 39.80612, longitude: -89.63587 },
  });
  Location.reverseGeocodeAsync.mockResolvedValue([
    {
      streetNumber: '9',
      street: 'Birch Ln',
      city: 'Springfield',
      region: 'IL',
      postalCode: '62702',
    },
  ]);
  Location.geocodeAsync.mockResolvedValue([]);
});

function renderForm(props) {
  const onSave = jest.fn(async () => {});
  render(
    <PropertyFormModal visible property={null} onSave={onSave} onClose={jest.fn()} {...props} />,
  );
  return onSave;
}

async function press(label) {
  await act(async () => {
    fireEvent.press(screen.getByText(label));
  });
}

test('my location pins it and fills the empty address', async () => {
  const onSave = renderForm();
  fireEvent.changeText(screen.getByLabelText('Name'), 'Birch House');
  await press('Use my current location');
  expect(Location.requestForegroundPermissionsAsync).toHaveBeenCalledTimes(1);
  expect(screen.getByLabelText('Address').props.value).toBe('9 Birch Ln, Springfield, IL 62702');
  expect(screen.getByText('Pinned at 39.8061, -89.6359')).toBeTruthy();
  await press('Save');
  expect(onSave).toHaveBeenCalledWith('Birch House', '9 Birch Ln, Springfield, IL 62702', '', {
    latitude: 39.80612,
    longitude: -89.63587,
  });
});

test('a typed address is never written over', async () => {
  renderForm();
  fireEvent.changeText(screen.getByLabelText('Address'), '9 Birch Lane');
  await press('Use my current location');
  expect(screen.getByLabelText('Address').props.value).toBe('9 Birch Lane');
  expect(Location.reverseGeocodeAsync).not.toHaveBeenCalled();
  expect(screen.getByText(/left as you typed it/)).toBeTruthy();
});

test('a no explains why, and the typed address still saves with no spot', async () => {
  Location.requestForegroundPermissionsAsync.mockResolvedValue({
    granted: false,
    canAskAgain: true,
  });
  const onSave = renderForm();
  await press('Use my current location');
  expect(screen.getByTestId('location-permission-notice')).toBeTruthy();
  expect(screen.getByText(/only to pin this property on your map/)).toBeTruthy();
  expect(screen.queryByText('Open Settings')).toBeNull();
  expect(Location.getCurrentPositionAsync).not.toHaveBeenCalled();
  fireEvent.changeText(screen.getByLabelText('Name'), 'Oak');
  fireEvent.changeText(screen.getByLabelText('Address'), '1 Oak St');
  await press('Save');
  // the quiet try on the map found nothing, so it saves without a spot
  expect(Location.geocodeAsync).toHaveBeenCalledWith('1 Oak St');
  expect(onSave).toHaveBeenCalledWith('Oak', '1 Oak St', '', null);
});

test('once the phone stops asking, the note offers Open Settings', async () => {
  Location.requestForegroundPermissionsAsync.mockResolvedValue({
    granted: false,
    canAskAgain: false,
  });
  renderForm();
  await press('Use my current location');
  expect(screen.getByText('Open Settings')).toBeTruthy();
});

test('Find address on map pins a typed address, or says it found nothing', async () => {
  const onSave = renderForm();
  fireEvent.changeText(screen.getByLabelText('Name'), 'Oak');
  fireEvent.changeText(screen.getByLabelText('Address'), 'nowhere special');
  await press('Find address on map');
  expect(screen.getByText(/Couldn't find that address on the map/)).toBeTruthy();
  Location.geocodeAsync.mockResolvedValue([{ latitude: 39.7, longitude: -89.7 }]);
  fireEvent.changeText(screen.getByLabelText('Address'), '1 Oak St, Springfield');
  await press('Find address on map');
  expect(screen.getByText('Pinned at 39.7000, -89.7000')).toBeTruthy();
  await press('Save');
  expect(onSave).toHaveBeenCalledWith('Oak', '1 Oak St, Springfield', '', {
    latitude: 39.7,
    longitude: -89.7,
  });
});

test('editing a pinned property can remove the spot', async () => {
  const onSave = renderForm({
    property: { id: 'p', name: 'Maple', address: '123 Maple St', latitude: 39.8, longitude: -89.6 },
  });
  expect(screen.getByText('Pinned at 39.8000, -89.6000')).toBeTruthy();
  await press('Remove location');
  await press('Save');
  // the address didn't change, so it doesn't look it up again
  expect(Location.geocodeAsync).not.toHaveBeenCalled();
  expect(onSave).toHaveBeenCalledWith('Maple', '123 Maple St', '', null);
});
