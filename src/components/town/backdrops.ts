import { townImageCss } from '@/utils/townImageUrls'

// 外框只设置图片地址。浏览器在场景真正用到背景或图集时才请求对应文件。
export const farmBackdrops = {
  '--art-farm-heirlooms': townImageCss('farm/heirlooms.webp'),
  '--art-farm-meadow-tiles': townImageCss('farm/meadow-tiles.webp'),
  '--art-farm-meadow': townImageCss('farm/meadow.webp'),
  '--art-farm-old-shop': townImageCss('farm/old-shop.webp'),
  '--art-farm-puzzle-desk': townImageCss('farm/puzzle-desk.webp'),
  '--art-farm-rotation-crops': townImageCss('farm/rotation-crops.webp'),
  '--art-farm-seed-fair': townImageCss('farm/seed-fair.webp'),
  '--art-farm-soil': townImageCss('farm/soil.webp'),
  '--art-town-boats': townImageCss('town/boats.webp'),
  '--art-town-crafts': townImageCss('town/crafts.webp'),
  '--art-town-harvest-regulars': townImageCss('town/harvest/regulars.webp'),
  '--art-town-harvest-rotation-dishes': townImageCss('town/harvest/rotation-dishes.webp'),
  '--art-town-harvest-rotation-visitors': townImageCss('town/harvest/rotation-visitors.webp'),
  '--art-town-supper': townImageCss('town/supper.webp'),
}

export const townBackdrops = {
  ...farmBackdrops,
  '--art-town-album-bird-small': townImageCss('town/album/bird-small.webp'),
  '--art-town-album-cat-small': townImageCss('town/album/cat-small.webp'),
  '--art-town-album-desk-portrait': townImageCss('town/album/desk-portrait.webp'),
  '--art-town-album-desk': townImageCss('town/album/desk.webp'),
  '--art-town-album-rabbit-small': townImageCss('town/album/rabbit-small.webp'),
  '--art-town-dock': townImageCss('town/dock.webp'),
  '--art-town-fixtures': townImageCss('town/fixtures.webp'),
  '--art-town-harvest-banners': townImageCss('town/harvest/banners.webp'),
  '--art-town-harvest-dusk': townImageCss('town/harvest/dusk.webp'),
  '--art-town-harvest-night': townImageCss('town/harvest/night.webp'),
  '--art-town-harvest-plates': townImageCss('town/harvest/plates.webp'),
  '--art-town-harvest-visitors': townImageCss('town/harvest/visitors.webp'),
  '--art-town-pond': townImageCss('town/pond.webp'),
  '--art-town-post-river': townImageCss('town/post-river.webp'),
  '--art-town-post': townImageCss('town/post.webp'),
  '--art-town-shift': townImageCss('town/shift.webp'),
  '--art-town-walk-seals': townImageCss('town/walk/seals.webp'),
}

export const gardenBackdrops = {
  '--art-town-crafts': townImageCss('town/crafts.webp'),
  '--art-town-flower-bridge': townImageCss('town/flower-bridge.webp'),
  '--art-town-flower-night': townImageCss('town/flower-night.webp'),
  '--art-town-garage': townImageCss('town/garage.webp'),
}
