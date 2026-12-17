export interface Spec {
  title: string
  value: string
  detail: string
}

export const PARTS = {
  dial: { title: 'Column-wheel flyback', value: '32 jewels', detail: 'Start or stop with the upper pusher. Reset or fly back with the lower one.' },
  case: { title: 'Tachymeter', value: '60–500', detail: 'Time one kilometre. The stopped centre hand points to your average speed in km/h.' },
  seconds: { title: 'Running seconds', value: '1 rpm', detail: 'The fourth arbor drives this register continuously, even when the chronograph is stopped.' },
  counter: { title: 'Minute recorder', value: '30 min', detail: 'A finger on the central wheel advances this register by one division every minute.' },
  reserve: { title: 'Power reserve', value: '48 h', detail: 'Eight full turns of the barrel store two days of energy. Red marks the last eight hours.' },
  date: { title: 'Date aperture', value: '1–31', detail: 'The date changes at midnight. Pull the crown to position 1 to correct short months.' },
  hands: { title: 'Coaxial handset', value: '12 ∶ 1', detail: 'The motion works reduce one turn of the minute hand to one twelfth of an hour-hand revolution.' },
  balance: { title: 'Balance Wheel & Hairspring', value: '4 Hz', detail: 'A blued spiral and a weighted gold rim complete four oscillations per second.' },
  escape: { title: 'Swiss Lever Escapement', value: '15T', detail: 'Ruby pallets alternately lock and release the escape wheel by half a tooth per beat.' },
  column: { title: 'Column Wheel', value: '8 pillars', detail: 'Each start or stop advances the ratchet 22.5° and changes the position of the clutch lever.' },
  clutch: { title: 'Horizontal Coupling Clutch', value: '40T', detail: 'The yoke pivots about the fourth arbor, keeping the coupling wheel in mesh with its driver.' },
  barrel: { title: 'Mainspring Barrel', value: '48 h', detail: 'The spring releases its stored energy through a 72-tooth drum, one turn every six hours.' },
  center: { title: 'Centre wheel', value: '1 rph', detail: 'The barrel turns the minute arbor through the first six-to-one mesh.' },
  third: { title: 'Third Wheel', value: '64T', detail: 'The third arbor turns 7½ times per hour and transmits torque to the fourth pinion.' },
  fourth: { title: 'Fourth Arbor', value: '1 rpm', detail: 'The running seconds and chronograph driving wheel share this continuously turning shaft.' },
  central: { title: 'Chronograph Wheel', value: '60T', detail: 'The clutch drives this wheel once per minute. A heart cam returns it to zero.' },
  minute: { title: 'Recording Wheel', value: '15T', detail: 'A single finger flicks the intermediate wheel once every minute, advancing the counter by 12°.' },
  heart: { title: 'Heart Cam & Hammer', value: '140 ms', detail: 'A steel hammer bears on the cam, taking the hand back to zero along the shorter path.' },
  bridge: { title: 'Côtes de Genève', value: 'Finish', detail: 'Parallel bands catch the light across the bevelled bridges. Ruby bearings support the wheel pivots.' },
  plate: { title: 'Mainplate', value: 'Perlage', detail: 'Overlapping circular graining decorates the plate that locates and supports the gear train.' },
  start: { title: 'Start / stop', value: 'T', detail: 'The upper pusher indexes the column wheel and engages or releases the horizontal clutch.' },
  reset: { title: 'Reset / flyback', value: 'R', detail: 'Reset when stopped. During timing, the hammer returns both hands to zero and starts the next interval.' },
  wind: { title: 'Wind mainspring', value: 'Pos 0', detail: 'Scroll or drag the crown up or down to wind. Each detent adds 1.8 hours. Click to pull the crown.' },
  quick: { title: 'Set date', value: 'Pos 1', detail: 'Scroll or drag to step the date forwards or backwards. Click again to stop the balance and set the time.' },
  hack: { title: 'Set time', value: 'Pos 2', detail: 'The balance is braked. Scroll or drag in five-minute steps. Click to push the crown in and restart.' },
} satisfies Record<string, Spec>

export type Part = keyof typeof PARTS
export const CROWN_PARTS = ['wind', 'quick', 'hack'] as const

