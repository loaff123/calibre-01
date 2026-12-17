import { Group } from 'three'
import { DEG, GOING, P, TAU, chronoMeshes, clamp, gearAngle, smooth, trainAt } from '../engine/gears'
import type { CaliberState } from '../engine/types'
import { impulse, type Kinematics } from '../engine/caliberEngine'
import { batch, disk, mount, part, plaque, ring } from './geometry'
import { bearing, jewel, pillar, screw } from './bearings'
import { TIERS, TRAIN, wheelGeometry } from './toothing'
import { mainspring } from './springs'
import type { Finishes } from './finishes'

/** The engine exposes bounded display phases at accelerated speeds. Derive
 * every hidden wheel from the same oscillator phase to keep tooth contact
 * and pallet locks coherent. The front registers retain the measured times. */
export function movementPose(s: CaliberState, k: Kinematics): Kinematics {
  const fast = s.speed > 1
  const train = fast ? trainAt(impulse(s.visualPhase).seconds) : k.train
  const [driver, driven] = chronoMeshes(k.clutch)
  const coupling = fast ? gearAngle(driver, train.fourth) : k.coupling
  let chronoWheel = k.chronoWheel + (s.chronoRunning ? train.fourth - k.train.fourth : 0)
  // The coupling wheel rolls on the driver as its pivot travels. Take up
  // the last fraction of a tooth before the opposite teeth begin to overlap.
  if (k.clutch > .46 && k.clutch < 1) {
    const error = (gearAngle(driven, coupling) - chronoWheel) * driven.zB
    chronoWheel += Math.atan2(Math.sin(error), Math.cos(error)) / driven.zB *
      smooth(clamp((k.clutch - .46) / .17))
  }
  // The braked rim can stop away from zero. Preserve its side of the horns
  // as the instrument's reported amplitude decays during a hack or run-down.
  const balance = s.amplitude >= 90 ? k.balance : Math.sin(TAU * s.visualPhase) * 90 * DEG
  return { ...k, train, coupling, chronoWheel, balance, springScale: 1 + .105 * balance / (300 * DEG) }
}

function drum(parent: Group, f: Finishes) {
  const barrel = bearing(parent, 'barrel', P.barrel)
  const wall = mount(barrel)
  part(wall, wheelGeometry(GOING[0].ra, 72, TIERS.barrel, -1), [f.brass, f.brightGold])
  disk(wall, f.flank, 0, 0, .342, .0145, .023, .003, 96)
  part(wall, ring(.31, .345, .02, .071, .003, 96), [f.brass, f.brightGold])
  part(wall, ring(.316, .336, .069, .075, .0018, 96), f.gold)
  part(wall, ring(.31, .32, .071, .074, .001, 96), f.mirror)
  for (let i = 0; i < 6; i++) {
    const a = i * TAU / 6
    screw(wall, f, .328 * Math.cos(a), .328 * Math.sin(a), .073, .012)
  }
  batch(wall)
  const arbor = mount(barrel)
  disk(arbor, f.steel, 0, 0, .047, .021, .076)
  plaque(arbor, f.gold, .009, .015, .031, .047, 0, .027, .001)
  const hook = mount(barrel)
  hook.rotation.z = .48
  plaque(hook, f.steel, .008, .015, .031, .308, 0, .027, .001)
  disk(arbor, f.mirror, 0, 0, .01, -.206, .024, .002, 32)
  jewel(arbor, f, 0, 0, .074, .033)
  jewel(arbor, f, 0, 0, .014, .03, true)
  batch(arbor)
  const coil = mainspring(barrel, f)
  return (angle: number, k: Kinematics) => {
    barrel.rotation.z = -angle
    // Both hooks are relative to the barrel. Its rotation is already
    // included by the parent, so only the stored turns enter the angle.
    arbor.rotation.z = coil(k.barrelTurns)
  }
}

export function* goingTrain(parent: Group, f: Finishes) {
  const barrel = drum(parent, f)
  yield
  const ids = ['center', 'third', 'fourth', 'escape'] as const
  const pivots: Group[] = []
  for (const [i, id] of ids.entries()) {
    const p = P[id]
    const shaft = bearing(parent, id, p)
    const pinion = TRAIN[i]
    part(shaft, wheelGeometry(pinion.rb, pinion.zB, pinion.tier, 0), [f.steel, f.edge])
    const wheel = TRAIN[i + 1]
    if (wheel) {
      part(shaft, wheelGeometry(wheel.ra, wheel.zA, wheel.tier, i === 1 ? 6 : 5), [f.brass, f.brightGold])
      const [z1, z2] = wheel.tier
      const r = wheel.ra * .863
      for (const h of [z1 - .0017, z2 - .0003]) {
        part(shaft, ring(r - .004, r, h, h + .002, .0007, 100), f.brightGold)
      }
      disk(shaft, [f.gold, f.brightGold], 0, 0, .037, z1 - .004, z2 + .004, .002, 32)
    } else {
      part(shaft, wheelGeometry(.109, 15, TIERS.escape, 5, 'club'), [f.steel, f.edge])
      part(shaft, ring(.072, .077, -.088, -.085, .001, 60), f.mirror)
    }
    const low = [-.075, -.055, -.075, -.103][i]
    const high = [.086, .054, .048, .041][i]
    pillar(shaft, f, P.center, low, high, i === 3 ? .007 : .0125)
    jewel(shaft, f, 0, 0, high, i === 3 ? .022 : .029)
    if (id === 'escape' || id === 'third') jewel(shaft, f, 0, 0, low, .019, true)
    pivots.push(batch(shaft))
    yield
  }
  return (k: Kinematics) => {
    barrel(k.train.barrel, k)
    pivots.forEach((node, i) => { node.rotation.z = -k.train[ids[i]] })
  }
}
