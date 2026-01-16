import React, { useState, useEffect } from 'react';
import { StyleSheet, View, SafeAreaView, StatusBar, Platform, ActivityIndicator, Text } from 'react-native';
import { WebView } from 'react-native-webview';

export default function App() {
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  
  // Your local dev server IP
  const webAppUrl = 'http://192.168.0.105:3000'; 

  // Inject JavaScript to fix Google Maps in WebView
  const injectedJavaScript = `
    (function() {
      // Enable touch events for Google Maps
      window.addEventListener('load', function() {
        console.log('WebView loaded successfully');
      });
      
      // Fix for Google Maps gestures
      if (typeof google !== 'undefined' && google.maps) {
        google.maps.event.addDomListener(window, 'load', function() {
          console.log('Google Maps loaded in WebView');
        });
      }
      
      // Prevent zoom issues
      var meta = document.createElement('meta');
      meta.name = 'viewport';
      meta.content = 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no';
      document.getElementsByTagName('head')[0].appendChild(meta);
    })();
    true; // Required for Android
  `;

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#2563eb" />
      
      <View style={styles.webviewContainer}>
        <WebView 
          source={{ uri: webAppUrl }} 
          style={styles.webview}
          
          // JavaScript & Storage
          javaScriptEnabled={true}
          domStorageEnabled={true}
          
          // Geolocation (Required for Google Maps)
          geolocationEnabled={true}
          
          // Loading
          startInLoadingState={true}
          renderLoading={() => (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color="#2563eb" />
              <Text style={styles.loadingText}>Loading RoadWizard Pro...</Text>
            </View>
          )}
          
          // Gestures & Interaction
          scalesPageToFit={true}
          allowsBackForwardNavigationGestures={true}
          
          // Security
          mixedContentMode="always"
          allowsInlineMediaPlayback={true}
          mediaPlaybackRequiresUserAction={false}
          
          // Inject custom JavaScript
          injectedJavaScript={injectedJavaScript}
          
          // Event Handlers
          onLoad={() => setIsLoading(false)}
          onError={(syntheticEvent) => {
            const { nativeEvent } = syntheticEvent;
            console.error('WebView error:', nativeEvent);
            setError(nativeEvent.description);
          }}
          onHttpError={(syntheticEvent) => {
            const { nativeEvent } = syntheticEvent;
            console.warn('HTTP error:', nativeEvent.statusCode);
          }}
          
          // Performance
          cacheEnabled={true}
          cacheMode="LOAD_DEFAULT"
          
          // Android-specific
          {...Platform.OS === 'android' && {
            androidHardwareAccelerationDisabled: false,
            androidLayerType: "hardware"
          }}
        />
        
        {error && (
          <View style={styles.errorContainer}>
            <Text style={styles.errorText}>⚠️ Connection Error</Text>
            <Text style={styles.errorDetails}>{error}</Text>
            <Text style={styles.errorHint}>
              Make sure your phone and PC are on the same Wi-Fi network (192.168.0.105)
            </Text>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#2563eb',
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0,
  },
  webviewContainer: {
    flex: 1,
    backgroundColor: '#fff',
  },
  webview: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  loadingContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 14,
    fontWeight: '600',
    color: '#475569',
  },
  errorContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 24,
  },
  errorText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#dc2626',
    marginBottom: 8,
  },
  errorDetails: {
    fontSize: 12,
    color: '#64748b',
    textAlign: 'center',
    marginBottom: 16,
  },
  errorHint: {
    fontSize: 11,
    color: '#94a3b8',
    textAlign: 'center',
    fontStyle: 'italic',
  },
});
