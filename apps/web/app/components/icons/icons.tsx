import { clsx } from 'clsx';
import { camelCase } from 'moderndash';
import type { JSX } from 'react';
import type { IconBaseProps } from 'react-icons';
import '@pillage-first/graphics/icons.css';
import {
  BsFillPeopleFill,
  BsMinecartLoaded,
  BsShieldFill,
} from 'react-icons/bs';
import { CgTimelapse } from 'react-icons/cg';
import { FaSpider, FaWarehouse } from 'react-icons/fa';
import {
  FaHandshakeAngle,
  FaPeopleGroup,
  FaSkull,
  FaStar,
} from 'react-icons/fa6';
import {
  GiBarbedSpear,
  GiBasket,
  GiBattleAxe,
  GiBearHead,
  GiBoar,
  GiBowArrow,
  GiBroadsword,
  GiCrocJaws,
  GiCrossedSwords,
  GiCurvyKnife,
  GiElephant,
  GiFist,
  GiGreekTemple,
  GiHuntingHorn,
  GiLeatherBoot,
  GiOpenTreasureChest,
  GiPointyHat,
  GiRallyTheTroops,
  GiRat,
  GiRoundShield,
  GiSaberToothedCatHead,
  GiSandSnake,
  GiShield,
  GiSiegeRam,
  GiSpearHook,
  GiSpikedMace,
  GiSpyglass,
  GiSwapBag,
  GiTwoCoins,
  GiVillage,
  GiWolfHead,
  GiWolfTrap,
} from 'react-icons/gi';
import { GrDocumentMissing } from 'react-icons/gr';
import { IoMdArrowRoundDown, IoMdArrowRoundUp } from 'react-icons/io';
import { IoBandageSharp } from 'react-icons/io5';
import {
  LuArchive,
  LuClock,
  LuShield,
  LuSword,
  LuSwords,
} from 'react-icons/lu';
import {
  PiFlagPennantFill,
  PiKeyhole,
  PiPath,
  PiWarehouseBold,
} from 'react-icons/pi';
import { RxCross2 } from 'react-icons/rx';
import {
  TbBat,
  TbBorderCorners,
  TbBrandSpeedtest,
  TbBuildingOff,
  TbFilter,
  TbLaurelWreath,
  TbShieldPlus,
  TbTooltip,
} from 'react-icons/tb';
import { TiMinus, TiPlus } from 'react-icons/ti';
import {
  PillageFirstCatapult,
  PillageFirstCavalryDefence,
  PillageFirstClay,
  PillageFirstClayClay,
  PillageFirstDefence,
  PillageFirstHorse,
  PillageFirstInfantryDefence,
  PillageFirstIron,
  PillageFirstIronIron,
  PillageFirstScroll,
  PillageFirstWheat,
  PillageFirstWheatClay,
  PillageFirstWheatIron,
  PillageFirstWheatWheat,
  PillageFirstWheatWood,
  PillageFirstWood,
  PillageFirstWoodWood,
} from '@pillage-first/graphics';
import type { Effect } from '@pillage-first/types/models/effect';
import type { MapMarker } from '@pillage-first/types/models/map-marker';
import type { Resource } from '@pillage-first/types/models/resource';
import type {
  EgyptianUnitId,
  GaulUnitId,
  HunUnitId,
  NatarUnitId,
  NatureUnitId,
  RomanUnitId,
  SpartanUnitId,
  TeutonUnitId,
  Unit,
} from '@pillage-first/types/models/unit';
import type { CamelCase } from '@pillage-first/utils/types';

type UncategorizedIconType =
  | 'missingIcon'
  | 'positiveChange'
  | 'negativeChange';

type ReportIconType =
  | 'attackerNoLoss'
  | 'attackerSomeLoss'
  | 'attackerFullLoss'
  | 'defenderNoLoss'
  | 'defenderSomeLoss'
  | 'defenderFullLoss'
  | 'scoutAttackerNoLoss'
  | 'scoutAttackerSomeLoss'
  | 'scoutAttackerFullLoss'
  | 'scoutDefenderNoLoss'
  | 'scoutDefenderSomeLoss'
  | 'scoutDefenderFullLoss'
  | 'outgoingMerchantsArrived'
  | 'incomingMerchantsArrived'
  | 'heroAdventure'
  | 'troopMovement'
  | 'huntingParty'
  | 'gatheringExpedition'
  | 'unitResearched'
  | 'unitImproved'
  | 'villageFounded'
  | 'scheduledConstructionCancelled';

type MapFiltersIconType =
  | 'mapFiltersToggle'
  | 'mapMagnificationIncrease'
  | 'mapMagnificationDecrease'
  | 'mapReputationToggle'
  | 'mapOasisIconsToggle'
  | 'mapTroopMovementsToggle'
  | 'mapWheatFieldIconToggle'
  | 'mapTileTooltipToggle'
  | 'mapMarker';

type CommonIconType = 'archived' | 'cancel';

export type ResourceCombinationIconType =
  | 'woodWheat'
  | 'clayWheat'
  | 'ironWheat'
  | 'woodWood'
  | 'clayClay'
  | 'ironIron'
  | 'wheatWheat';

type VillageIconType = 'populationCropConsumption' | 'troopsCropConsumption';

type RomanTroopIconType = CamelCase<RomanUnitId>;

type GaulTroopIconType = CamelCase<GaulUnitId>;

type TeutonTroopIconType = CamelCase<TeutonUnitId>;

type HunTroopIconType = CamelCase<HunUnitId>;

type EgyptianTroopIconType = CamelCase<EgyptianUnitId>;

type SpartanTroopIconType = CamelCase<SpartanUnitId>;

type NatarTroopIconType = CamelCase<NatarUnitId>;

type NatureTroopIconType = CamelCase<NatureUnitId>;

type UnitAttributeType = 'unitSpeed';

type TroopMovementType =
  | 'deploymentOutgoing'
  | 'deploymentIncoming'
  | 'offensiveMovementOutgoing'
  | 'offensiveMovementIncoming'
  | 'adventure'
  | 'findNewVillage'
  | 'huntingParty'
  | 'gatheringTrip';

type UnitIconType =
  | 'hero'
  | RomanTroopIconType
  | GaulTroopIconType
  | TeutonTroopIconType
  | HunTroopIconType
  | EgyptianTroopIconType
  | SpartanTroopIconType
  | NatarTroopIconType
  | NatureTroopIconType;

type OtherIconType =
  | 'population'
  | 'culturePoints'
  | 'troopLosses'
  | 'troopsHospitalized'
  | 'troopsImprisoned';

type HeroIconType = 'heroRevivalDuration' | 'silver';

export type IconType =
  | MapMarker['icon']
  | UncategorizedIconType
  | CommonIconType
  | UnitAttributeType
  | ReportIconType
  | ResourceCombinationIconType
  | Resource
  | MapFiltersIconType
  | VillageIconType
  | UnitIconType
  | OtherIconType
  | TroopMovementType
  | HeroIconType
  | Effect['id'];

export const icons: Record<IconType, (props: IconBaseProps) => JSX.Element> = {
  silver: (props) => (
    <GiTwoCoins
      {...props}
      className={clsx('text-gray-400 dark:text-gray-300', props.className)}
    />
  ),
  missingIcon: (props) => <GrDocumentMissing {...props} />,
  troopLosses: (props) => <FaSkull {...props} />,
  troopsHospitalized: (props) => <IoBandageSharp {...props} />,
  troopsImprisoned: (props) => <GiWolfTrap {...props} />,
  archived: (props) => <LuArchive {...props} />,
  cancel: (props) => (
    <RxCross2
      {...props}
      className={clsx('text-red-500', props.className)}
    />
  ),
  positiveChange: (props) => (
    <IoMdArrowRoundUp
      {...props}
      className={clsx('text-green-500', props.className)}
    />
  ),
  negativeChange: (props) => (
    <IoMdArrowRoundDown
      {...props}
      className={clsx('text-green-500', props.className)}
    />
  ),

  // Resources
  wood: (props) => <PillageFirstWood {...props} />,
  clay: (props) => <PillageFirstClay {...props} />,
  iron: (props) => <PillageFirstIron {...props} />,
  wheat: (props) => <PillageFirstWheat {...props} />,
  woodWheat: (props) => <PillageFirstWheatWood {...props} />,
  clayWheat: (props) => <PillageFirstWheatClay {...props} />,
  ironWheat: (props) => <PillageFirstWheatIron {...props} />,
  woodWood: (props) => <PillageFirstWoodWood {...props} />,
  clayClay: (props) => <PillageFirstClayClay {...props} />,
  ironIron: (props) => <PillageFirstIronIron {...props} />,
  wheatWheat: (props) => <PillageFirstWheatWheat {...props} />,

  // Map controls
  mapFiltersToggle: (props) => <TbFilter {...props} />,
  mapMagnificationIncrease: (props) => <TiPlus {...props} />,
  mapMagnificationDecrease: (props) => <TiMinus {...props} />,
  mapReputationToggle: (props) => <TbBorderCorners {...props} />,
  mapOasisIconsToggle: (props) => icons.wood(props),
  mapTroopMovementsToggle: (props) => <LuSwords {...props} />,
  mapWheatFieldIconToggle: (props) => icons.wheat(props),
  mapTileTooltipToggle: (props) => <TbTooltip {...props} />,
  mapMarker: (props) => <PiFlagPennantFill {...props} />,
  mapMarkerAttack: (props) => <LuSwords {...props} />,
  mapMarkerDefence: (props) => <BsShieldFill {...props} />,
  mapMarkerScout: (props) => <PillageFirstScroll {...props} />,
  mapMarkerResources: (props) => icons.wood(props),
  mapMarkerSettlement: (props) => <GiVillage {...props} />,
  mapMarkerDanger: (props) => <FaSkull {...props} />,
  mapMarkerTreasure: (props) => <GiOpenTreasureChest {...props} />,

  // Reports
  attackerNoLoss: (props) => (
    <LuSwords
      {...props}
      className={clsx('text-green-500 dark:text-green-400', props.className)}
    />
  ),
  attackerSomeLoss: (props) => (
    <LuSwords
      {...props}
      className={clsx('text-yellow-500 dark:text-yellow-400', props.className)}
    />
  ),
  attackerFullLoss: (props) => (
    <LuSwords
      {...props}
      className={clsx('text-red-500', props.className)}
    />
  ),
  defenderNoLoss: (props) => (
    <LuShield
      {...props}
      className={clsx('text-green-500 dark:text-green-400', props.className)}
    />
  ),
  defenderSomeLoss: (props) => (
    <LuShield
      {...props}
      className={clsx('text-yellow-500 dark:text-yellow-400', props.className)}
    />
  ),
  defenderFullLoss: (props) => (
    <LuShield
      {...props}
      className={clsx('text-red-500', props.className)}
    />
  ),
  scoutAttackerNoLoss: (props) => (
    <PillageFirstScroll
      {...props}
      className={clsx(
        'pf-scroll--report',
        'text-green-500 dark:text-green-400',
        props.className,
      )}
    />
  ),
  scoutAttackerSomeLoss: (props) => (
    <PillageFirstScroll
      {...props}
      className={clsx(
        'pf-scroll--report',
        'text-yellow-500 dark:text-yellow-400',
        props.className,
      )}
    />
  ),
  scoutAttackerFullLoss: (props) => (
    <PillageFirstScroll
      {...props}
      className={clsx('pf-scroll--report', 'text-red-500', props.className)}
    />
  ),
  scoutDefenderNoLoss: (props) => (
    <PillageFirstScroll
      {...props}
      className={clsx(
        'pf-scroll--report',
        'text-green-500 dark:text-green-400',
        props.className,
      )}
    />
  ),
  scoutDefenderSomeLoss: (props) => (
    <PillageFirstScroll
      {...props}
      className={clsx(
        'pf-scroll--report',
        'text-yellow-500 dark:text-yellow-400',
        props.className,
      )}
    />
  ),
  scoutDefenderFullLoss: (props) => (
    <PillageFirstScroll
      {...props}
      className={clsx('pf-scroll--report', 'text-red-500', props.className)}
    />
  ),
  outgoingMerchantsArrived: (props) => (
    <FaHandshakeAngle
      {...props}
      className={clsx('text-taupe-300', props.className)}
    />
  ),
  incomingMerchantsArrived: (props) => (
    <FaHandshakeAngle
      {...props}
      className={clsx('text-taupe-300', props.className)}
    />
  ),
  heroAdventure: (props) => icons.adventure(props),
  troopMovement: (props) => (
    <TbShieldPlus
      {...props}
      className={clsx('text-green-500', props.className)}
    />
  ),
  huntingParty: (props) => (
    <GiHuntingHorn
      {...props}
      className={clsx('text-taupe-400', props.className)}
    />
  ),
  gatheringExpedition: (props) => (
    <GiBasket
      {...props}
      className={clsx('text-mauve-600', props.className)}
    />
  ),
  unitResearched: (props) => icons.unitResearchDuration(props),
  unitImproved: (props) => icons.unitImprovementDuration(props),
  villageFounded: (props) => icons.findNewVillage(props),
  scheduledConstructionCancelled: (props) => (
    <TbBuildingOff
      {...props}
      className={clsx('text-red-500', props.className)}
    />
  ),

  // Effects

  populationCropConsumption: (props) => (
    <BsFillPeopleFill
      {...props}
      className={clsx('text-yellow-200 dark:text-yellow-400', props.className)}
    />
  ),
  troopsCropConsumption: (props) => (
    <GiRallyTheTroops
      {...props}
      className={clsx('text-muted-foreground', props.className)}
    />
  ),
  warehouseCapacity: (props) => (
    <FaWarehouse
      {...props}
      className={clsx('text-muted-foreground', props.className)}
    />
  ),
  granaryCapacity: (props) => (
    <PiWarehouseBold
      {...props}
      className={clsx('text-muted-foreground', props.className)}
    />
  ),
  buildingDuration: (props) => <CgTimelapse {...props} />,
  infantryDefence: (props) => <PillageFirstInfantryDefence {...props} />,
  cavalryDefence: (props) => <PillageFirstCavalryDefence {...props} />,
  population: (props) => (
    <FaPeopleGroup
      {...props}
      className={clsx('text-muted-foreground', props.className)}
    />
  ),
  culturePoints: (props) => (
    <GiGreekTemple
      {...props}
      className={clsx('text-muted-foreground', props.className)}
    />
  ),
  attack: (props) => (
    <LuSwords
      {...props}
      className={clsx('text-muted-foreground', props.className)}
    />
  ),
  defence: (props) => <PillageFirstDefence {...props} />,
  defenceBonus: (props) => <PillageFirstDefence {...props} />,
  buildingDurability: (props) => <PillageFirstDefence {...props} />,
  residenceTrainingDuration: (props) => <LuClock {...props} />,
  barracksTrainingDuration: (props) => <LuClock {...props} />,
  greatBarracksTrainingDuration: (props) => <LuClock {...props} />,
  stableTrainingDuration: (props) => <LuClock {...props} />,
  greatStableTrainingDuration: (props) => <LuClock {...props} />,
  workshopTrainingDuration: (props) => <LuClock {...props} />,
  hospitalTrainingDuration: (props) => <LuClock {...props} />,
  unitSpeed: (props) => <TbBrandSpeedtest {...props} />,
  unitCarryCapacity: (props) => (
    <GiSwapBag
      {...props}
      className={clsx('text-muted-foreground', props.className)}
    />
  ),
  unitWheatConsumption: (props) => icons.wheat(props),
  trapperCapacity: (props) => <GiWolfTrap {...props} />,
  merchantCapacity: (props) => <BsMinecartLoaded {...props} />,
  merchantAmount: (props) => <FaHandshakeAngle {...props} />,
  woodProduction: (props) => icons.wood(props),
  clayProduction: (props) => icons.clay(props),
  ironProduction: (props) => icons.iron(props),
  wheatProduction: (props) => icons.wheat(props),
  unitImprovementDuration: (props) => <LuClock {...props} />,
  unitResearchDuration: (props) => <LuClock {...props} />,
  crannyCapacity: (props) => <PiKeyhole {...props} />,
  revealedIncomingTroopsAmount: (props) => <GiSpyglass {...props} />,
  unitSpeedAfter20Fields: (props) => (
    <GiLeatherBoot
      {...props}
      className={clsx('text-stone-800 dark:text-stone-300', props.className)}
    />
  ),
  merchantSpeed: (props) => icons.missingIcon(props),

  // Special troops
  hero: (props) => (
    <FaStar
      {...props}
      className={clsx('text-yellow-400 dark:text-yellow-500', props.className)}
    />
  ),

  // Roman troops
  legionnaire: (props) => <LuSword {...props} />,
  praetorian: (props) => <LuSword {...props} />,
  imperian: (props) => <LuSword {...props} />,
  romanScout: (props) => (
    <PillageFirstScroll
      {...props}
      className={clsx('pf-scroll--roman', props.className)}
    />
  ),
  equitesImperatoris: (props) => (
    <PillageFirstHorse
      {...props}
      className={clsx('pf-horse--equites-imperatoris', props.className)}
    />
  ),
  equitesCaesaris: (props) => (
    <PillageFirstHorse
      {...props}
      className={clsx('pf-horse--equites-caesaris', props.className)}
    />
  ),
  romanRam: (props) => <GiSiegeRam {...props} />,
  romanCatapult: (props) => <PillageFirstCatapult {...props} />,
  romanChief: (props) => (
    <TbLaurelWreath
      {...props}
      className={clsx('text-green-700 dark:text-green-500', props.className)}
    />
  ),
  romanSettler: (props) => (
    <GiPointyHat
      {...props}
      className={clsx('pf-settler--roman', props.className)}
    />
  ),

  // Gaul troops
  phalanx: (props) => <GiBarbedSpear {...props} />,
  swordsman: (props) => <GiBroadsword {...props} />,
  gaulScout: (props) => (
    <PillageFirstScroll
      {...props}
      className={clsx('pf-scroll--gaul', props.className)}
    />
  ),
  theutatesThunder: (props) => (
    <PillageFirstHorse
      {...props}
      className={clsx('pf-horse--theutates-thunder', props.className)}
    />
  ),
  druidrider: (props) => (
    <PillageFirstHorse
      {...props}
      className={clsx('pf-horse--druidrider', props.className)}
    />
  ),
  haeduan: (props) => (
    <PillageFirstHorse
      {...props}
      className={clsx('pf-horse--haeduan', props.className)}
    />
  ),
  gaulRam: (props) => <GiSiegeRam {...props} />,
  gaulCatapult: (props) => <PillageFirstCatapult {...props} />,
  gaulChief: (props) => (
    <TbLaurelWreath
      {...props}
      className={clsx('text-green-700 dark:text-green-500', props.className)}
    />
  ),
  gaulSettler: (props) => (
    <GiPointyHat
      {...props}
      className={clsx('pf-settler--gaul', props.className)}
    />
  ),

  // Teuton troops
  clubswinger: (props) => <GiSpikedMace {...props} />,
  spearman: (props) => <GiBarbedSpear {...props} />,
  axeman: (props) => <GiBattleAxe {...props} />,
  teutonicScout: (props) => (
    <PillageFirstScroll
      {...props}
      className={clsx('pf-scroll--teutonic', props.className)}
    />
  ),
  paladin: (props) => (
    <PillageFirstHorse
      {...props}
      className={clsx('pf-horse--paladin', props.className)}
    />
  ),
  teutonicKnight: (props) => (
    <PillageFirstHorse
      {...props}
      className={clsx('pf-horse--teutonic-knight', props.className)}
    />
  ),
  teutonicRam: (props) => <GiSiegeRam {...props} />,
  teutonicCatapult: (props) => <PillageFirstCatapult {...props} />,
  teutonicChief: (props) => (
    <TbLaurelWreath
      {...props}
      className={clsx('text-green-700 dark:text-green-500', props.className)}
    />
  ),
  teutonicSettler: (props) => (
    <GiPointyHat
      {...props}
      className={clsx('pf-settler--teutonic', props.className)}
    />
  ),

  // Egyptian troops
  slaveMilitia: (props) => <GiFist {...props} />,
  ashWarden: (props) => <GiRoundShield {...props} />,
  khopeshWarrior: (props) => <GiCurvyKnife {...props} />,
  egyptianScout: (props) => (
    <PillageFirstScroll
      {...props}
      className={clsx('pf-scroll--egyptian', props.className)}
    />
  ),
  anhurGuard: (props) => (
    <PillageFirstHorse
      {...props}
      className={clsx('pf-horse--anhur-guard', props.className)}
    />
  ),
  reshephChariot: (props) => (
    <PillageFirstHorse
      {...props}
      className={clsx('pf-horse--resheph-chariot', props.className)}
    />
  ),
  egyptianRam: (props) => <GiSiegeRam {...props} />,
  egyptianCatapult: (props) => <PillageFirstCatapult {...props} />,
  egyptianChief: (props) => (
    <TbLaurelWreath
      {...props}
      className={clsx('text-green-700 dark:text-green-500', props.className)}
    />
  ),
  egyptianSettler: (props) => (
    <GiPointyHat
      {...props}
      className={clsx('pf-settler--egyptian', props.className)}
    />
  ),

  // Hun troops
  mercenary: (props) => <GiCrossedSwords {...props} />,
  bowman: (props) => <GiBowArrow {...props} />,
  hunScout: (props) => (
    <PillageFirstScroll
      {...props}
      className={clsx('pf-scroll--hun', props.className)}
    />
  ),
  steppeRider: (props) => (
    <PillageFirstHorse
      {...props}
      className={clsx('pf-horse--steppe-rider', props.className)}
    />
  ),
  marksman: (props) => (
    <PillageFirstHorse
      {...props}
      className={clsx('pf-horse--marksman', props.className)}
    />
  ),
  marauder: (props) => (
    <PillageFirstHorse
      {...props}
      className={clsx('pf-horse--marauder', props.className)}
    />
  ),
  hunRam: (props) => <GiSiegeRam {...props} />,
  hunCatapult: (props) => <PillageFirstCatapult {...props} />,
  hunChief: (props) => (
    <TbLaurelWreath
      {...props}
      className={clsx('text-green-700 dark:text-green-500', props.className)}
    />
  ),
  hunSettler: (props) => (
    <GiPointyHat
      {...props}
      className={clsx('pf-settler--hun', props.className)}
    />
  ),

  // Spartan troops
  hoplite: (props) => <GiBarbedSpear {...props} />,
  shieldsman: (props) => <LuShield {...props} />,
  twinsteelTherion: (props) => <LuSwords {...props} />,
  spartanScout: (props) => (
    <PillageFirstScroll
      {...props}
      className={clsx('pf-scroll--spartan', props.className)}
    />
  ),
  elpidaRider: (props) => (
    <PillageFirstHorse
      {...props}
      className={clsx('pf-horse--elpida-rider', props.className)}
    />
  ),
  corinthianCrusher: (props) => (
    <PillageFirstHorse
      {...props}
      className={clsx('pf-horse--corinthian-crusher', props.className)}
    />
  ),
  spartanRam: (props) => <GiSiegeRam {...props} />,
  spartanCatapult: (props) => <PillageFirstCatapult {...props} />,
  spartanChief: (props) => (
    <TbLaurelWreath
      {...props}
      className={clsx('text-green-700 dark:text-green-500', props.className)}
    />
  ),
  spartanSettler: (props) => (
    <GiPointyHat
      {...props}
      className={clsx('pf-settler--spartan', props.className)}
    />
  ),

  // Natarian troops
  pikeman: (props) => <GiSpearHook {...props} />,
  thornedWarrior: (props) => <GiSpikedMace {...props} />,
  guardsman: (props) => <GiShield {...props} />,
  axerider: (props) => (
    <PillageFirstHorse
      {...props}
      className={clsx('pf-horse--axerider', props.className)}
    />
  ),
  natarianScout: (props) => (
    <PillageFirstScroll
      {...props}
      className={clsx('pf-scroll--natarian', props.className)}
    />
  ),
  natarianKnight: (props) => (
    <PillageFirstHorse
      {...props}
      className={clsx('pf-horse--natarian-knight', props.className)}
    />
  ),
  natarianRam: (props) => <GiSiegeRam {...props} />,
  natarianCatapult: (props) => <PillageFirstCatapult {...props} />,
  natarianChief: (props) => (
    <TbLaurelWreath
      {...props}
      className={clsx('text-green-700 dark:text-green-500', props.className)}
    />
  ),
  natarianSettler: (props) => (
    <GiPointyHat
      {...props}
      className={clsx('pf-settler--natarian', props.className)}
    />
  ),

  // Nature
  rat: (props) => (
    <GiRat
      {...props}
      className={clsx('text-stone-800 dark:text-stone-300', props.className)}
    />
  ),
  spider: (props) => (
    <FaSpider
      {...props}
      className={clsx('text-stone-400 dark:text-stone-300', props.className)}
    />
  ),
  serpent: (props) => (
    <GiSandSnake
      {...props}
      className={clsx('text-yellow-600 dark:text-yellow-500', props.className)}
    />
  ),
  bat: (props) => (
    <TbBat
      {...props}
      className={clsx('text-stone-600 dark:text-stone-400', props.className)}
    />
  ),
  wildBoar: (props) => (
    <GiBoar
      {...props}
      className={clsx('text-stone-700 dark:text-stone-400', props.className)}
    />
  ),
  wolf: (props) => (
    <GiWolfHead
      {...props}
      className={clsx('text-stone-500 dark:text-stone-400', props.className)}
    />
  ),
  bear: (props) => (
    <GiBearHead
      {...props}
      className={clsx('text-stone-700 dark:text-stone-400', props.className)}
    />
  ),
  crocodile: (props) => (
    <GiCrocJaws
      {...props}
      className={clsx('text-green-700 dark:text-green-500', props.className)}
    />
  ),
  tiger: (props) => (
    <GiSaberToothedCatHead
      {...props}
      className={clsx('text-orange-600 dark:text-orange-500', props.className)}
    />
  ),
  elephant: (props) => <GiElephant {...props} />,

  // Troop movements
  deploymentOutgoing: (props) => (
    <BsShieldFill
      {...props}
      className={clsx('text-yellow-500 dark:text-yellow-400', props.className)}
    />
  ),
  deploymentIncoming: (props) => (
    <BsShieldFill
      {...props}
      className={clsx('text-green-600 dark:text-green-500', props.className)}
    />
  ),
  offensiveMovementOutgoing: (props) => (
    <LuSwords
      {...props}
      className={clsx('text-yellow-500 dark:text-yellow-400', props.className)}
    />
  ),
  offensiveMovementIncoming: (props) => (
    <LuSwords
      {...props}
      className={clsx('text-red-500', props.className)}
    />
  ),
  adventure: (props) => (
    <PiPath
      {...props}
      className={clsx('text-blue-500', props.className)}
    />
  ),
  findNewVillage: (props) => (
    <GiPointyHat
      {...props}
      className={clsx('text-blue-500', props.className)}
    />
  ),
  gatheringTrip: (props) => (
    <GiSwapBag
      {...props}
      className={clsx(
        'text-emerald-600 dark:text-emerald-500',
        props.className,
      )}
    />
  ),

  // Hero
  heroRevivalDuration: (props) => <CgTimelapse {...props} />,
};

export const unitIdToUnitIconMapper = (unitId: Unit['id']): UnitIconType => {
  return camelCase(unitId) as UnitIconType;
};
