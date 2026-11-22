const artifactsPath = '/v1/artifacts'

export function artifactUrl(id: string) {
  return `${artifactsPath}/${id}`
}
