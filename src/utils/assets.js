import { assetBasePath } from "@/utils/constants";

export function getAssetPath(assetPathFromBase) {
    if (assetPathFromBase.startsWith("/")) {
        return `${assetBasePath}${assetPathFromBase}`;
    }
    return `${assetBasePath}/${assetPathFromBase}`;
}

// An application's mascot, or the default one when it has none
export function mascotOf(application) {
    return getAssetPath(application.mascotAssetPath || '/default-mascot.jpg');
}
