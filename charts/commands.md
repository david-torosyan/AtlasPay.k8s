# ==================== CHART CREATION ====================

# Create a new Helm chart with default templates
helm create identity

# Validate chart syntax and structure
helm lint ./charts/identity

# Generate Kubernetes YAML without deploying
helm template identity ./charts/identity -n atlaspay

# Compare generated YAML with existing Kubernetes resources
helm template identity ./charts/identity -n atlaspay | kubectl diff -f -


# ==================== INSTALLATION ====================

# Install a new Helm release
helm install identity ./charts/identity -n atlaspay

# Install and create the namespace if it doesn't exist
helm install identity ./charts/identity -n atlaspay --create-namespace

# Install and take ownership of existing Kubernetes resources
helm install identity ./charts/identity -n atlaspay --take-ownership

# Simulate installation without modifying Kubernetes
helm install identity ./charts/identity -n atlaspay --dry-run=server

# Install and wait until resources are ready
helm install identity ./charts/identity -n atlaspay --wait


# ==================== UPGRADES ====================

# Update an existing Helm release
helm upgrade identity ./charts/identity -n atlaspay

# Install if release doesn't exist, otherwise upgrade
helm upgrade --install identity ./charts/identity -n atlaspay

# Override a specific value from values.yaml
helm upgrade identity ./charts/identity -n atlaspay --set api.replicaCount=3

# Override the Docker image tag
helm upgrade identity ./charts/identity -n atlaspay --set-string api.image.tag=1.2.0

# Use a custom values file for a specific environment
helm upgrade identity ./charts/identity -n atlaspay -f values-prod.yaml

# Upgrade while preserving previously supplied values
helm upgrade identity ./charts/identity -n atlaspay --reuse-values

# Upgrade using chart defaults instead of previously supplied values
helm upgrade identity ./charts/identity -n atlaspay --reset-values


# ==================== RELEASE INSPECTION ====================

# List Helm releases in a specific namespace
helm list -n atlaspay

# List Helm releases across all namespaces
helm list -A

# List releases including failed and pending releases
helm list -n atlaspay --all

# Show detailed release status
helm status identity -n atlaspay

# Show release revision history
helm history identity -n atlaspay

# Show user-supplied configuration values
helm get values identity -n atlaspay

# Show all computed configuration values
helm get values identity -n atlaspay --all

# Show Kubernetes manifests stored in the Helm release
helm get manifest identity -n atlaspay

# Show all available release information
helm get all identity -n atlaspay

# Show release notes
helm get notes identity -n atlaspay


# ==================== ROLLBACK ====================

# Roll back to the previous revision
helm rollback identity -n atlaspay

# Roll back to a specific revision
helm rollback identity 1 -n atlaspay


# ==================== UNINSTALLATION ====================

# Delete a release and its managed Kubernetes resources
helm uninstall identity -n atlaspay

# Delete a release but preserve its release history
helm uninstall identity -n atlaspay --keep-history


# ==================== REPOSITORIES ====================

# Add a Helm chart repository
helm repo add argo https://argoproj.github.io/argo-helm

# Update local repository indexes
helm repo update

# List configured repositories
helm repo list

# Search for charts in configured repositories
helm search repo argo

# Search for all available versions of a chart
helm search repo argo/argo-cd --versions

# Search Artifact Hub for publicly available charts
helm search hub prometheus

# Remove a configured repository
helm repo remove argo


# ==================== CHART INFORMATION ====================

# Show default values of a chart
helm show values argo/argo-cd

# Show chart metadata
helm show chart argo/argo-cd

# Show chart documentation
helm show readme argo/argo-cd

# Show all chart information
helm show all argo/argo-cd

# Download a chart locally
helm pull argo/argo-cd

# Download and extract a chart
helm pull argo/argo-cd --untar


# ==================== DEPENDENCIES ====================

# List chart dependencies
helm dependency list ./charts/identity

# Resolve and download chart dependencies
helm dependency update ./charts/identity

# Restore dependencies using Chart.lock
helm dependency build ./charts/identity


# ==================== PACKAGING ====================

# Package a chart into a .tgz archive
helm package ./charts/identity

# Package a chart into a specific directory
helm package ./charts/identity --destination ./packages


# ==================== OCI REGISTRY ====================

# Authenticate with an OCI registry
helm registry login registry.example.com

# Push a packaged Helm chart to an OCI registry
helm push identity-0.1.0.tgz oci://registry.example.com/charts

# Download a chart from an OCI registry
helm pull oci://registry.example.com/charts/identity --version 0.1.0

# Log out from an OCI registry
helm registry logout registry.example.com


# ==================== TESTING AND DEBUGGING ====================

# Execute tests defined in an installed Helm chart
helm test identity -n atlaspay

# Render templates with additional debugging information
helm template identity ./charts/identity -n atlaspay --debug

# Check installed Helm version
helm version

# Show Helm environment configuration
helm env

# Show help for a specific command
helm install --help

# Show all available Helm commands
helm --help