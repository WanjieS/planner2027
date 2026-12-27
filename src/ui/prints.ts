import type { ImageSourcePropType } from 'react-native';
import type { FolderId } from './nav';

/** Painted by scripts/make-prints.py. */
export const PRINT: Record<FolderId, { folder: ImageSourcePropType; ribbon: ImageSourcePropType }> = {
  today: { folder: require('../../assets/prints/leopard.png'), ribbon: require('../../assets/prints/leopard-ribbon.jpg') },
  money: { folder: require('../../assets/prints/snow.png'), ribbon: require('../../assets/prints/snow-ribbon.jpg') },
  ceo: { folder: require('../../assets/prints/croc.png'), ribbon: require('../../assets/prints/croc-ribbon.jpg') },
  career: { folder: require('../../assets/prints/zebra.png'), ribbon: require('../../assets/prints/zebra-ribbon.jpg') },
  academics: { folder: require('../../assets/prints/tortoise.png'), ribbon: require('../../assets/prints/tortoise-ribbon.jpg') },
  social: { folder: require('../../assets/prints/cheetah.png'), ribbon: require('../../assets/prints/cheetah-ribbon.jpg') },
  wellness: { folder: require('../../assets/prints/pebble.png'), ribbon: require('../../assets/prints/pebble-ribbon.jpg') },
  bsc: { folder: require('../../assets/prints/giraffe.png'), ribbon: require('../../assets/prints/giraffe-ribbon.jpg') },
  opps: { folder: require('../../assets/prints/ostrich.png'), ribbon: require('../../assets/prints/ostrich-ribbon.jpg') },
};
/** Width over height of a folder picture. */
export const FOLDER_RATIO = 480 / 390;
